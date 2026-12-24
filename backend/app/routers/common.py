from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.config import DEMO_MODE, UNIVERSITY_NAME
from app.database import get_db
from app.models import DepartmentSetting, Driver, Notification, Route, RouteStop, Vehicle
from app.services.gps_monitoring_service import gps_freshness
from app.services.occupancy_service import compute_vehicle_occupancy

router = APIRouter(prefix="/api", tags=["Shared"])


@router.get("/health")
def health_check():
    return {
        "status": "ok",
        "university": UNIVERSITY_NAME,
        "service": "CampusRide API",
        "version": "2.0.0",
    }


@router.get("/public/info")
def public_info(db: Session = Depends(get_db)):
    settings = {s.key: s.value for s in db.query(DepartmentSetting).all()}
    return {
        "university_name": UNIVERSITY_NAME,
        "demo_mode": DEMO_MODE,
        "control_room_phone": settings.get("control_room_phone", "+91 884 238 1100"),
        "emergency_helpline": settings.get("emergency_helpline", "+91 884 238 1199"),
        "demo_notice": "Aditya University demo dataset active." if DEMO_MODE else None,
    }


def serialize_route_detail(r: Route, db: Session | None = None) -> dict:
    v = r.assigned_vehicle
    occ = compute_vehicle_occupancy(db, v) if (v and db) else None
    fresh = gps_freshness(v) if v else None
    return {
        "id": r.id,
        "route_code": r.route_code,
        "name": r.name,
        "corridor_zone": r.corridor_zone,
        "description": r.description,
        "morning_departure": r.morning_departure,
        "evening_departure": r.evening_departure,
        "distance_km": r.distance_km,
        "estimated_duration_min": r.estimated_duration_min,
        "corridor_tolerance_m": r.corridor_tolerance_m,
        "is_active": r.is_active,
        "assigned_vehicle_id": r.assigned_vehicle_id,
        "vehicle": {
            "id": v.id,
            "vehicle_code": v.vehicle_code,
            "registration_number": v.registration_number,
            "model": v.model,
            "status": v.status,
            "total_seats": v.total_seats,
            "last_latitude": v.last_latitude,
            "last_longitude": v.last_longitude,
            "last_speed_kmh": v.last_speed_kmh,
            "last_location_at": v.last_location_at.isoformat() if v.last_location_at else None,
            "gps_freshness": fresh,
            "occupancy": occ,
            "driver": {
                "name": v.driver.user.full_name,
                "phone": v.driver.user.phone,
                "employee_code": v.driver.employee_code,
            } if (v.driver and v.driver.user) else None,
        } if v else None,
        "stops": [
            {
                "id": rs.stop.id,
                "route_stop_id": rs.id,
                "stop_code": rs.stop.stop_code,
                "name": rs.stop.name,
                "sequence_order": rs.sequence_order,
                "morning_time": rs.morning_time,
                "evening_time": rs.evening_time,
                "distance_from_start_km": rs.distance_from_start_km,
                "latitude": rs.stop.latitude,
                "longitude": rs.stop.longitude,
                "geofence_radius_m": rs.stop.geofence_radius_m,
                "landmark": rs.stop.landmark,
                "is_campus_terminal": rs.stop.is_campus_terminal,
            }
            for rs in sorted(r.route_stops, key=lambda x: x.sequence_order)
        ],
    }


@router.get("/routes")
def list_routes(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    routes = (
        db.query(Route)
        .options(
            joinedload(Route.route_stops).joinedload(RouteStop.stop),
            joinedload(Route.assigned_vehicle).joinedload(Vehicle.driver).joinedload(Driver.user),
        )
        .order_by(Route.route_code.asc())
        .all()
    )
    return [serialize_route_detail(r, db) for r in routes]


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Notification).filter(Notification.id == notification_id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.is_read = True
    db.commit()
    return {"id": n.id, "is_read": True}
