import math
from datetime import datetime, timezone
from sqlalchemy.orm import Session, joinedload

from app.config import (
    DEFAULT_GPS_STALE_SECONDS,
    DEFAULT_ROUTE_CORRIDOR_METERS,
    DEFAULT_STOP_GEOFENCE_METERS,
    DEFAULT_UNEXPECTED_STOP_SECONDS,
)
from app.models import Incident, Notification, Route, RouteStop, Stop, Trip, TripLocation, Vehicle
from app.services.allocation_service import haversine_m


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def point_to_segment_distance_m(plat: float, plon: float, alat: float, alon: float, blat: float, blon: float) -> float:
    """Projects lat/lon locally onto equirectangular tangent plane to compute shortest distance to segment AB in meters."""
    cos_lat = math.cos(math.radians((alat + blat) / 2.0))
    m_per_deg_lat = 111320.0
    m_per_deg_lon = 111320.0 * cos_lat

    px, py = (plon - alon) * m_per_deg_lon, (plat - alat) * m_per_deg_lat
    bx, by = (blon - alon) * m_per_deg_lon, (blat - alat) * m_per_deg_lat
    ab_len_sq = bx * bx + by * by
    if ab_len_sq == 0:
        return math.hypot(px, py)
    t = max(0.0, min(1.0, (px * bx + py * by) / ab_len_sq))
    proj_x, proj_y = t * bx, t * by
    return math.hypot(px - proj_x, py - proj_y)


def distance_from_route_corridor_m(lat: float, lon: float, route_stops: list[RouteStop]) -> float:
    ordered = sorted(route_stops, key=lambda rs: rs.sequence_order)
    if not ordered:
        return 0.0
    if len(ordered) == 1:
        return haversine_m(lat, lon, ordered[0].stop.latitude, ordered[0].stop.longitude)
    best = float("inf")
    for i in range(len(ordered) - 1):
        a, b = ordered[i].stop, ordered[i + 1].stop
        d = point_to_segment_distance_m(lat, lon, a.latitude, a.longitude, b.latitude, b.longitude)
        if d < best:
            best = d
    return round(best, 1)


def is_within_approved_stop(lat: float, lon: float, route_stops: list[RouteStop], fallback_radius_m: float = DEFAULT_STOP_GEOFENCE_METERS) -> Stop | None:
    for rs in route_stops:
        st = rs.stop
        rad = st.geofence_radius_m or fallback_radius_m
        if haversine_m(lat, lon, st.latitude, st.longitude) <= rad:
            return st
    return None


def gps_freshness(vehicle: Vehicle, stale_seconds: int = DEFAULT_GPS_STALE_SECONDS) -> dict:
    if vehicle.last_latitude is None or vehicle.last_longitude is None or vehicle.last_location_at is None:
        return {
            "gps_state": "offline",
            "is_live": False,
            "age_seconds": None,
            "label": "GPS unavailable — no signal received",
        }
    age = int((utcnow() - vehicle.last_location_at).total_seconds())
    if age > stale_seconds:
        mins = max(1, round(age / 60))
        return {
            "gps_state": "stale",
            "is_live": False,
            "age_seconds": age,
            "label": f"Stale GPS — last seen {mins}m ago",
        }
    return {
        "gps_state": "live",
        "is_live": True,
        "age_seconds": age,
        "label": "Live GPS active",
    }


def process_gps_update(
    db: Session,
    trip: Trip,
    vehicle: Vehicle,
    latitude: float,
    longitude: float,
    speed_kmh: float | None = None,
    accuracy_m: float | None = None,
    source: str = "device_geolocation",
    stationary_threshold_seconds: int = DEFAULT_UNEXPECTED_STOP_SECONDS,
) -> dict:
    """Persists real GPS ping, runs unexpected-stop & route-deviation engines, returns generated alerts."""
    now = utcnow()
    prev_lat, prev_lon = vehicle.last_latitude, vehicle.last_longitude

    loc = TripLocation(
        trip_id=trip.id,
        vehicle_id=vehicle.id,
        latitude=latitude,
        longitude=longitude,
        speed_kmh=speed_kmh,
        accuracy_m=accuracy_m,
        source=source,
        recorded_at=now,
    )
    db.add(loc)

    vehicle.last_latitude = latitude
    vehicle.last_longitude = longitude
    vehicle.last_speed_kmh = speed_kmh
    vehicle.last_location_at = now
    vehicle.gps_source = source
    trip.gps_sharing_active = True

    route = db.query(Route).options(joinedload(Route.route_stops).joinedload(RouteStop.stop)).filter(Route.id == trip.route_id).first()
    alerts_created = []

    if not route or not route.route_stops:
        db.flush()
        return {"alerts": alerts_created, "deviation_m": 0.0, "at_approved_stop": None}

    # 1. Route deviation detection
    tolerance = route.corridor_tolerance_m or DEFAULT_ROUTE_CORRIDOR_METERS
    deviation_m = distance_from_route_corridor_m(latitude, longitude, route.route_stops)
    if deviation_m > tolerance:
        existing_dev = (
            db.query(Incident)
            .filter(
                Incident.trip_id == trip.id,
                Incident.category == "route_deviation",
                Incident.status.in_(["open", "acknowledged", "investigating"]),
            )
            .first()
        )
        if not existing_dev:
            inc_num = db.query(Incident).count() + 101
            code = f"INC-{now.year}-{inc_num:03d}"
            inc = Incident(
                incident_code=code,
                reported_by_role="system",
                vehicle_id=vehicle.id,
                route_id=route.id,
                trip_id=trip.id,
                category="route_deviation",
                severity="high",
                title=f"Route deviation detected on {vehicle.registration_number} ({int(deviation_m)}m off corridor)",
                description=f"Vehicle moved {int(deviation_m)}m outside the approved {int(tolerance)}m corridor for route {route.route_code}. Verify with driver immediately.",
                latitude=latitude,
                longitude=longitude,
                location_note=f"GPS ({latitude:.5f}, {longitude:.5f})",
                metric_value=deviation_m,
                status="open",
            )
            db.add(inc)
            trip.status = "deviated"
            db.add(
                Notification(
                    title=f"Route Deviation — {vehicle.registration_number}",
                    message=f"{int(deviation_m)}m off assigned route {route.route_code}. Incident {code} raised for supervisor review.",
                    audience_role="supervisor",
                    priority="critical",
                    category="route_deviation",
                )
            )
            alerts_created.append({"type": "route_deviation", "code": code, "distance_m": deviation_m})

    # 2. Unexpected stop detection (ignores approved stops & short pauses)
    approved_stop = is_within_approved_stop(latitude, longitude, route.route_stops)
    is_stationary = (speed_kmh is not None and speed_kmh < 2.0) or (
        prev_lat is not None and prev_lon is not None and haversine_m(prev_lat, prev_lon, latitude, longitude) < 25.0
    )

    if is_stationary and not approved_stop:
        if not vehicle.stationary_since:
            vehicle.stationary_since = now
        stationary_secs = (now - vehicle.stationary_since).total_seconds()
        if stationary_secs >= stationary_threshold_seconds:
            existing_stop = (
                db.query(Incident)
                .filter(
                    Incident.trip_id == trip.id,
                    Incident.category == "unexpected_stop",
                    Incident.status.in_(["open", "acknowledged", "investigating"]),
                )
                .first()
            )
            if not existing_stop:
                mins = max(1, round(stationary_secs / 60))
                inc_num = db.query(Incident).count() + 101
                code = f"INC-{now.year}-{inc_num:03d}"
                inc = Incident(
                    incident_code=code,
                    reported_by_role="system",
                    vehicle_id=vehicle.id,
                    route_id=route.id,
                    trip_id=trip.id,
                    category="unexpected_stop",
                    severity="high",
                    title=f"Unexpected stop on {vehicle.registration_number} ({mins} min outside stop geofence)",
                    description=f"Vehicle has remained stationary for {mins} minute(s) outside any approved Aditya University bus stop on {route.route_code}.",
                    latitude=latitude,
                    longitude=longitude,
                    location_note=f"GPS ({latitude:.5f}, {longitude:.5f})",
                    metric_value=float(mins),
                    status="open",
                )
                db.add(inc)
                trip.status = "stopped_unexpected"
                db.add(
                    Notification(
                        title=f"Unexpected Stop — {vehicle.registration_number}",
                        message=f"Stationary for {mins}m outside approved stop geofence on {route.route_code}.",
                        audience_role="supervisor",
                        priority="warning",
                        category="unexpected_stop",
                    )
                )
                alerts_created.append({"type": "unexpected_stop", "code": code, "stationary_min": mins})
    else:
        vehicle.stationary_since = None
        if approved_stop:
            rs_match = next((rs for rs in route.route_stops if rs.stop_id == approved_stop.id), None)
            if rs_match:
                trip.current_stop_id = approved_stop.id
                trip.current_stop_sequence = rs_match.sequence_order

    db.flush()
    return {
        "alerts": alerts_created,
        "deviation_m": deviation_m,
        "at_approved_stop": approved_stop.name if approved_stop else None,
        "recorded_at": now.isoformat(),
    }
