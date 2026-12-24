import math
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session, joinedload

from app.config import DEFAULT_RESERVATION_TTL_MINUTES
from app.models import (
    Notification,
    Route,
    RouteStop,
    SeatReservation,
    Stop,
    Student,
    StudentAllocation,
    SupervisorAction,
    Trip,
    Vehicle,
)
from app.services.occupancy_service import compute_vehicle_occupancy


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def find_compatible_vehicles(
    db: Session,
    exclude_vehicle_id: int | None,
    pickup_stop_id: int | None = None,
    dropoff_stop_id: int | None = None,
    origin_route_id: int | None = None,
    min_seats: int = 1,
) -> list[dict]:
    """Scores candidate buses for smart alternative allocation or breakdown replacement."""
    vehicles = (
        db.query(Vehicle)
        .options(
            joinedload(Vehicle.routes).joinedload(Route.route_stops).joinedload(RouteStop.stop),
            joinedload(Vehicle.driver),
        )
        .filter(Vehicle.status.in_(["active", "reserve"]))
        .all()
    )

    origin_route = db.query(Route).filter(Route.id == origin_route_id).first() if origin_route_id else None
    pickup_stop = db.query(Stop).filter(Stop.id == pickup_stop_id).first() if pickup_stop_id else None

    candidates = []
    for v in vehicles:
        if exclude_vehicle_id and v.id == exclude_vehicle_id:
            continue
        occ = compute_vehicle_occupancy(db, v)
        if occ["available_seats"] < min_seats:
            continue

        route = v.routes[0] if v.routes else None
        route_stop_ids = {rs.stop_id for rs in route.route_stops} if route else set()
        score = 0.0
        reasons = []

        # Seat availability weight
        score += min(30.0, occ["available_seats"] * 1.5)
        reasons.append(f"{occ['available_seats']} seats free")

        # Pickup / dropoff compatibility
        if pickup_stop_id and pickup_stop_id in route_stop_ids:
            score += 35.0
            reasons.append("serves exact pickup stop")
        elif pickup_stop and route and route.route_stops:
            nearest = min(
                haversine_m(pickup_stop.latitude, pickup_stop.longitude, rs.stop.latitude, rs.stop.longitude)
                for rs in route.route_stops
            )
            if nearest <= 1800:
                score += max(5.0, 22.0 - (nearest / 100.0))
                reasons.append(f"stop within {int(nearest)}m")

        if dropoff_stop_id and dropoff_stop_id in route_stop_ids:
            score += 20.0
            reasons.append("serves destination stop")

        # Same corridor zone bonus
        if origin_route and route and route.corridor_zone == origin_route.corridor_zone:
            score += 18.0
            reasons.append(f"same zone ({route.corridor_zone})")

        # Reserve / standby vehicle preference for breakdowns
        if v.status == "reserve":
            score += 12.0
            reasons.append("standby reserve vehicle")

        # Active trip check
        active_trip = (
            db.query(Trip)
            .filter(Trip.vehicle_id == v.id, Trip.status.in_(["in_progress", "delayed"]))
            .first()
        )
        if active_trip:
            score += 10.0
            reasons.append("active on corridor")

        # Estimated ETA if GPS available
        eta_min = None
        if pickup_stop and v.last_latitude is not None and v.last_longitude is not None:
            dist_km = haversine_m(v.last_latitude, v.last_longitude, pickup_stop.latitude, pickup_stop.longitude) / 1000.0
            speed = v.last_speed_kmh if (v.last_speed_kmh and v.last_speed_kmh > 8) else 28.0
            eta_min = max(2, round((dist_km / speed) * 60))

        candidates.append({
            "vehicle_id": v.id,
            "vehicle_code": v.vehicle_code,
            "registration_number": v.registration_number,
            "model": v.model,
            "status": v.status,
            "driver_name": v.driver.user.full_name if (v.driver and v.driver.user) else "Unassigned",
            "route_id": route.id if route else None,
            "route_code": route.route_code if route else "Standby",
            "route_name": route.name if route else "Flexible Reserve Dispatch",
            "available_seats": occ["available_seats"],
            "occupied_seats": occ["occupied_seats"],
            "total_seats": occ["total_seats"],
            "occupancy_pct": occ["occupancy_pct"],
            "eta_minutes": eta_min,
            "compatibility_score": round(score, 1),
            "match_reasons": reasons,
        })

    candidates.sort(key=lambda c: -c["compatibility_score"])
    return candidates


def create_alternative_reservation(
    db: Session,
    student: Student,
    original_vehicle: Vehicle,
    reason: str,
    actor_user_id: int | None = None,
    auto_reserve: bool = True,
) -> dict:
    """Recommends best compatible bus and reserves a seat (or queues pending supervisor request)."""
    alloc = student.allocation
    candidates = find_compatible_vehicles(
        db,
        exclude_vehicle_id=original_vehicle.id,
        pickup_stop_id=alloc.pickup_stop_id if alloc else None,
        dropoff_stop_id=alloc.dropoff_stop_id if alloc else None,
        origin_route_id=alloc.route_id if alloc else None,
        min_seats=1,
    )

    count = db.query(SeatReservation).count() + 101
    res_code = f"RES-{utcnow().year}-{count:04d}"

    if not candidates:
        # No suitable alternative bus exists -> queue pending request & alert supervisor
        db.add(
            Notification(
                title=f"Pending Seat Request — {student.student_code}",
                message=f"{student.user.full_name} could not board full bus {original_vehicle.registration_number}. No compatible bus had available seats. Manual supervisor action required.",
                audience_role="supervisor",
                priority="critical",
                category="allocation",
                created_by_user_id=actor_user_id,
            )
        )
        db.flush()
        return {
            "allocated": False,
            "status": "pending_supervisor",
            "message": f"Bus {original_vehicle.registration_number} is full and no compatible alternative bus is currently available. Reassignment is awaiting supervisor confirmation.",
            "recommendations": [],
        }

    best = candidates[0]
    alt_vehicle = db.query(Vehicle).filter(Vehicle.id == best["vehicle_id"]).first()

    # Guard against double-reservation race condition
    existing_active = (
        db.query(SeatReservation)
        .filter(SeatReservation.student_id == student.id, SeatReservation.status == "reserved")
        .first()
    )
    if existing_active:
        return {
            "allocated": True,
            "status": "already_reserved",
            "reservation_code": existing_active.reservation_code,
            "recommended_vehicle": best,
            "recommendations": candidates[:3],
            "message": f"Active seat reservation {existing_active.reservation_code} already exists on {alt_vehicle.registration_number}.",
        }

    # Re-verify capacity inside transaction before reserving
    fresh_occ = compute_vehicle_occupancy(db, alt_vehicle)
    if fresh_occ["available_seats"] < 1:
        return {
            "allocated": False,
            "status": "pending_supervisor",
            "message": "Selected alternative bus just reached full capacity. Awaiting supervisor assignment.",
            "recommendations": candidates[1:4],
        }

    expires_at = utcnow() + timedelta(minutes=DEFAULT_RESERVATION_TTL_MINUTES)
    res = SeatReservation(
        reservation_code=res_code,
        student_id=student.id,
        original_vehicle_id=original_vehicle.id,
        vehicle_id=alt_vehicle.id,
        route_id=best["route_id"],
        pickup_stop_id=alloc.pickup_stop_id if alloc else None,
        dropoff_stop_id=alloc.dropoff_stop_id if alloc else None,
        reason=reason,
        status="reserved" if auto_reserve else "pending_supervisor",
        compatibility_score=best["compatibility_score"],
        expires_at=expires_at,
    )
    db.add(res)

    # Notify student, drivers, and supervisor
    db.add_all([
        Notification(
            title=f"Seat Reserved on Alternative Bus {alt_vehicle.registration_number}",
            message=f"Because {original_vehicle.registration_number} is full, CampusRide reserved a seat for you on {alt_vehicle.registration_number} ({best['route_code']}). Reservation {res_code} is valid for {DEFAULT_RESERVATION_TTL_MINUTES} minutes.",
            audience_role="student",
            target_user_id=student.user_id,
            priority="warning",
            category="allocation",
            created_by_user_id=actor_user_id,
        ),
        Notification(
            title=f"Reassignment Alert — {res_code}",
            message=f"Student {student.user.full_name} ({student.student_code}) reserved a seat on {alt_vehicle.registration_number} from full bus {original_vehicle.registration_number}.",
            audience_role="supervisor",
            priority="warning",
            category="allocation",
            created_by_user_id=actor_user_id,
        ),
        Notification(
            title=f"Additional Passenger Assigned — {alt_vehicle.registration_number}",
            message=f"Student {student.student_code} holds reservation {res_code} due to capacity overflow on {original_vehicle.registration_number}.",
            audience_role="driver",
            priority="informational",
            category="allocation",
            created_by_user_id=actor_user_id,
        ),
    ])
    db.flush()

    return {
        "allocated": True,
        "status": res.status,
        "reservation_id": res.id,
        "reservation_code": res.reservation_code,
        "expires_at": res.expires_at.isoformat(),
        "recommended_vehicle": best,
        "recommendations": candidates[:3],
        "message": f"Bus {original_vehicle.registration_number} is FULL. Reserved seat {res.reservation_code} on compatible bus {alt_vehicle.registration_number} ({best['available_seats']} seats available prior to reservation).",
    }
