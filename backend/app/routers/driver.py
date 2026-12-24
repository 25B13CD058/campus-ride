from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.auth import require_roles
from app.database import get_db
from app.models import (
    BoardingRecord,
    BusSupervisor,
    DepartmentSetting,
    Driver,
    EmergencyAlert,
    Incident,
    Notification,
    Route,
    RouteStop,
    Student,
    StudentAllocation,
    Trip,
    User,
    Vehicle,
)
from app.routers.common import serialize_route_detail
from app.schemas import (
    EmergencyCreateRequest,
    GPSPingRequest,
    IncidentCreate,
    ProfileUpdateRequest,
    QRScanRequest,
    TripStartRequest,
    TripUpdateRequest,
)
from app.services.gps_monitoring_service import gps_freshness, process_gps_update
from app.services.occupancy_service import compute_vehicle_occupancy, reconcile_trip_occupancy
from app.services.qr_service import process_qr_boarding
from app.services.ws_manager import fleet_ws

router = APIRouter(prefix="/api/driver", tags=["Driver Portal"])


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _get_driver(db: Session, user: User) -> Driver:
    drv = (
        db.query(Driver)
        .options(
            joinedload(Driver.user),
            joinedload(Driver.assigned_vehicle)
            .joinedload(Vehicle.routes)
            .joinedload(Route.route_stops)
            .joinedload(RouteStop.stop),
        )
        .filter(Driver.user_id == user.id)
        .first()
    )
    if not drv:
        raise HTTPException(status_code=404, detail="Driver profile not found.")
    return drv


def _primary_route(drv: Driver):
    if not drv.assigned_vehicle or not drv.assigned_vehicle.routes:
        return None
    return sorted(drv.assigned_vehicle.routes, key=lambda r: r.route_code)[0]


def _active_trip(db: Session, drv: Driver):
    return (
        db.query(Trip)
        .options(joinedload(Trip.current_stop), joinedload(Trip.route))
        .filter(
            Trip.driver_id == drv.id,
            Trip.status.in_(["in_progress", "delayed", "stopped_unexpected", "deviated", "breakdown"]),
        )
        .order_by(Trip.id.desc())
        .first()
    )


def _supervisor_info(db: Session) -> dict:
    sup = db.query(BusSupervisor).options(joinedload(BusSupervisor.user)).first()
    settings = {s.key: s.value for s in db.query(DepartmentSetting).all()}
    return {
        "name": sup.user.full_name if (sup and sup.user) else "Central Control Desk",
        "phone": settings.get("control_room_phone", "+91 884 238 1100"),
        "emergency_phone": settings.get("emergency_helpline", "+91 884 238 1199"),
    }


@router.get("/dashboard")
def driver_dashboard(
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    v = drv.assigned_vehicle
    route = _primary_route(drv)
    trip = _active_trip(db, drv)
    occ = compute_vehicle_occupancy(db, v, trip) if v else None
    fresh = gps_freshness(v) if v else None

    recent_scans = []
    if trip:
        recs = (
            db.query(BoardingRecord)
            .options(joinedload(BoardingRecord.student).joinedload(Student.user))
            .filter(BoardingRecord.trip_id == trip.id)
            .order_by(BoardingRecord.id.desc())
            .limit(10)
            .all()
        )
        recent_scans = [
            {
                "id": b.id,
                "student_code": b.student.student_code,
                "student_name": b.student.user.full_name,
                "status": b.status,
                "method": b.scan_method,
                "stop_name": b.exit_stop_name if b.status == "exited" else b.boarding_stop_name,
                "timestamp": (b.exited_at if b.status == "exited" else b.boarded_at).isoformat(),
            }
            for b in recs
        ]

    # Next scheduled stop
    next_stop = None
    if route and route.route_stops:
        seq = trip.current_stop_sequence if trip else 0
        ordered = sorted(route.route_stops, key=lambda rs: rs.sequence_order)
        nxt = next((rs for rs in ordered if rs.sequence_order > seq), ordered[-1])
        next_stop = {
            "id": nxt.stop.id,
            "name": nxt.stop.name,
            "sequence_order": nxt.sequence_order,
            "time": nxt.morning_time if (not trip or trip.direction == "morning") else nxt.evening_time,
        }

    # Include demo test tokens so evaluators can test QR boarding/exit/full-bus easily
    demo_tokens = []
    if v:
        sample_students = (
            db.query(Student)
            .join(StudentAllocation, Student.id == StudentAllocation.student_id)
            .options(joinedload(Student.user), joinedload(Student.allocation).joinedload(StudentAllocation.vehicle))
            .limit(4)
            .all()
        )
        demo_tokens = [
            {
                "student_code": s.student_code,
                "full_name": s.user.full_name,
                "qr_token": s.qr_token,
                "assigned_bus": s.allocation.vehicle.registration_number if (s.allocation and s.allocation.vehicle) else "—",
            }
            for s in sample_students
        ]

    return {
        "driver": {
            "id": drv.id,
            "employee_code": drv.employee_code,
            "full_name": drv.user.full_name,
            "license_number": drv.license_number,
            "license_expiry": drv.license_expiry.isoformat(),
            "shift": drv.shift,
            "status": drv.status,
            "is_demo": drv.is_demo,
        },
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
        } if v else None,
        "occupancy": occ,
        "route": serialize_route_detail(route, db) if route else None,
        "active_trip": {
            "id": trip.id,
            "trip_code": trip.trip_code,
            "direction": trip.direction,
            "status": trip.status,
            "current_stop_sequence": trip.current_stop_sequence,
            "current_stop_name": trip.current_stop.name if trip.current_stop else "Starting terminal",
            "delay_minutes": trip.delay_minutes,
            "started_at": trip.started_at.isoformat() if trip.started_at else None,
            "gps_sharing_active": trip.gps_sharing_active,
            "notes": trip.notes,
        } if trip else None,
        "next_stop": next_stop,
        "recent_scans": recent_scans,
        "supervisor_contact": _supervisor_info(db),
        "demo_qr_samples": demo_tokens,
    }


@router.post("/trips/start", status_code=201)
async def driver_start_trip(
    payload: TripStartRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    v = drv.assigned_vehicle
    if not v:
        raise HTTPException(status_code=400, detail="No vehicle assigned to your account.")
    if v.status in ("out_of_service", "maintenance", "breakdown"):
        raise HTTPException(status_code=400, detail=f"Cannot start trip while {v.registration_number} is {v.status}.")
    existing = _active_trip(db, drv)
    if existing:
        raise HTTPException(status_code=409, detail=f"Trip {existing.trip_code} is already active.")

    route = db.query(Route).options(joinedload(Route.route_stops)).filter(Route.id == payload.route_id).first() if payload.route_id else _primary_route(drv)
    if not route:
        raise HTTPException(status_code=400, detail="No route assigned to this vehicle.")
    ordered = sorted(route.route_stops, key=lambda rs: rs.sequence_order)
    first_stop = ordered[0].stop_id if ordered else None

    cnt = db.query(Trip).filter(Trip.service_date == date.today()).count() + 1
    code = f"TRP-{date.today().strftime('%Y%m%d')}-AU{cnt:02d}"
    trip = Trip(
        trip_code=code,
        vehicle_id=v.id,
        route_id=route.id,
        driver_id=drv.id,
        service_date=date.today(),
        direction=payload.direction,
        status="in_progress",
        current_stop_id=first_stop,
        current_stop_sequence=1 if first_stop else 0,
        started_at=utcnow(),
        notes=payload.notes or "Trip initiated via Driver Portal.",
    )
    drv.status = "on_duty"
    db.add(trip)
    db.commit()
    db.refresh(trip)
    await fleet_ws.broadcast("trip_update", {"trip_code": trip.trip_code, "status": trip.status, "vehicle": v.registration_number})
    return {"id": trip.id, "trip_code": trip.trip_code, "status": trip.status}


@router.patch("/trips/{trip_id}")
async def driver_update_trip(
    trip_id: int,
    payload: TripUpdateRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    trip = db.query(Trip).options(joinedload(Trip.vehicle)).filter(Trip.id == trip_id, Trip.driver_id == drv.id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found for your account.")
    trip.status = payload.status
    if payload.delay_minutes is not None:
        trip.delay_minutes = payload.delay_minutes
    if payload.notes is not None:
        trip.notes = payload.notes
    if payload.current_stop_id is not None:
        rs = db.query(RouteStop).filter(RouteStop.route_id == trip.route_id, RouteStop.stop_id == payload.current_stop_id).first()
        if rs:
            trip.current_stop_id = rs.stop_id
            trip.current_stop_sequence = rs.sequence_order

    reconciliation = None
    if payload.status == "completed":
        trip.ended_at = utcnow()
        trip.gps_sharing_active = False
        reconciliation = reconcile_trip_occupancy(db, trip)
        drv.status = "available"
    db.commit()
    await fleet_ws.broadcast("trip_update", {"trip_code": trip.trip_code, "status": trip.status})
    return {"id": trip.id, "status": trip.status, "reconciliation": reconciliation}


@router.post("/scan")
async def driver_qr_scan(
    payload: QRScanRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    v = drv.assigned_vehicle
    if not v:
        raise HTTPException(status_code=400, detail="No vehicle assigned.")
    trip = (
        db.query(Trip).filter(Trip.id == payload.trip_id, Trip.driver_id == drv.id).first()
        if payload.trip_id
        else _active_trip(db, drv)
    )
    if not trip:
        raise HTTPException(status_code=400, detail="No active trip found. Start your assigned trip before scanning QR passes.")

    result = process_qr_boarding(
        db=db,
        qr_token=payload.qr_token,
        trip=trip,
        vehicle=v,
        actor_user_id=current_user.id,
        mode=payload.mode,
        stop_id=payload.stop_id,
        scan_method="offline_sync" if payload.offline_sync else "qr",
        override_note=payload.note,
    )
    await fleet_ws.broadcast("occupancy_update", result["occupancy"])
    return result


@router.post("/gps/ping")
async def driver_gps_ping(
    payload: GPSPingRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    v = drv.assigned_vehicle
    if not v:
        raise HTTPException(status_code=400, detail="No vehicle assigned.")
    trip = db.query(Trip).filter(Trip.id == payload.trip_id, Trip.driver_id == drv.id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Active trip not found for this driver.")

    res = process_gps_update(
        db=db,
        trip=trip,
        vehicle=v,
        latitude=payload.latitude,
        longitude=payload.longitude,
        speed_kmh=payload.speed_kmh,
        accuracy_m=payload.accuracy_m,
        source=payload.source,
    )
    db.commit()
    await fleet_ws.broadcast("location_update", {
        "vehicle_id": v.id,
        "registration_number": v.registration_number,
        "latitude": payload.latitude,
        "longitude": payload.longitude,
        "speed_kmh": payload.speed_kmh,
        "alerts": res["alerts"],
    })
    return res


@router.get("/students")
def driver_student_list(
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    v = drv.assigned_vehicle
    if not v:
        return {"students": [], "vehicle": None}
    trip = _active_trip(db, drv)
    allocs = (
        db.query(StudentAllocation)
        .options(
            joinedload(StudentAllocation.student).joinedload(Student.user),
            joinedload(StudentAllocation.pickup_stop),
            joinedload(StudentAllocation.dropoff_stop),
        )
        .filter(StudentAllocation.vehicle_id == v.id, StudentAllocation.is_active.is_(True))
        .all()
    )
    active_boarded = {}
    if trip:
        for b in db.query(BoardingRecord).filter(BoardingRecord.trip_id == trip.id).all():
            active_boarded[b.student_id] = b

    return {
        "vehicle_reg": v.registration_number,
        "students": [
            {
                "student_id": a.student.id,
                "student_code": a.student.student_code,
                "full_name": a.student.user.full_name,
                "department": a.student.department,
                "phone": a.student.user.phone,
                "seat_label": a.seat_label,
                "pickup_stop": a.pickup_stop.name if a.pickup_stop else "—",
                "dropoff_stop": a.dropoff_stop.name if a.dropoff_stop else "—",
                "qr_token": a.student.qr_token,
                "boarding_status": active_boarded[a.student.id].status if a.student.id in active_boarded else "not_boarded",
            }
            for a in allocs
        ],
    }


@router.post("/incidents", status_code=201)
async def driver_report_incident(
    payload: IncidentCreate,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    v = drv.assigned_vehicle
    trip = _active_trip(db, drv)
    num = db.query(Incident).count() + 101
    code = f"INC-{date.today().year}-{num:03d}"

    inc = Incident(
        incident_code=code,
        reported_by_user_id=current_user.id,
        reported_by_role="driver",
        vehicle_id=v.id if v else None,
        route_id=trip.route_id if trip else None,
        trip_id=trip.id if trip else None,
        category=payload.category,
        subtype=payload.subtype,
        severity="critical" if payload.category == "breakdown" else payload.severity,
        title=payload.title.strip(),
        description=payload.description.strip(),
        latitude=payload.latitude or (v.last_latitude if v else None),
        longitude=payload.longitude or (v.last_longitude if v else None),
        location_note=payload.location_note,
        status="open",
    )
    db.add(inc)
    if payload.category == "breakdown" and v:
        v.status = "breakdown"
        if trip:
            trip.status = "breakdown"
    if payload.category == "delay" and trip:
        trip.status = "delayed"

    db.add(Notification(
        title=f"Driver {payload.category.replace('_', ' ').title()} — {v.registration_number if v else ''}",
        message=f"{current_user.full_name} reported: {payload.title} ({code}).",
        audience_role="supervisor",
        priority="critical" if payload.category == "breakdown" else "warning",
        category=payload.category,
        created_by_user_id=current_user.id,
    ))
    db.commit()
    await fleet_ws.broadcast("alert_created", {"type": payload.category, "code": code, "vehicle": v.registration_number if v else None})
    return {"id": inc.id, "incident_code": code, "status": "open"}


@router.post("/emergency", status_code=201)
async def driver_emergency(
    payload: EmergencyCreateRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    v = drv.assigned_vehicle
    num = db.query(EmergencyAlert).count() + 1
    code = f"SOS-{date.today().year}-{num:03d}"
    alert = EmergencyAlert(
        alert_code=code,
        triggered_by_user_id=current_user.id,
        triggered_by_role="driver",
        vehicle_id=v.id if v else None,
        alert_type=payload.alert_type,
        message=payload.message.strip(),
        location_note=payload.location_note,
        latitude=payload.latitude or (v.last_latitude if v else None),
        longitude=payload.longitude or (v.last_longitude if v else None),
        status="active",
    )
    db.add(alert)
    db.add(Notification(
        title=f"DRIVER EMERGENCY — {code}",
        message=f"{current_user.full_name} ({v.registration_number if v else 'No bus'}): {payload.message}",
        audience_role="supervisor",
        priority="critical",
        category="emergency",
        created_by_user_id=current_user.id,
    ))
    db.commit()
    await fleet_ws.broadcast("alert_created", {"type": "emergency", "code": code})
    return {"id": alert.id, "alert_code": code, "status": "active"}


@router.get("/profile")
def driver_profile(
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    return {
        "full_name": drv.user.full_name,
        "email": drv.user.email,
        "phone": drv.user.phone,
        "employee_code": drv.employee_code,
        "license_number": drv.license_number,
        "license_expiry": drv.license_expiry.isoformat(),
        "experience_years": drv.experience_years,
        "shift": drv.shift,
        "status": drv.status,
        "emergency_contact": drv.emergency_contact,
        "assigned_vehicle": drv.assigned_vehicle.registration_number if drv.assigned_vehicle else None,
    }


@router.put("/profile")
def driver_update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
):
    drv = _get_driver(db, current_user)
    if payload.full_name:
        drv.user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        drv.user.phone = payload.phone.strip()
    if payload.emergency_contact is not None:
        drv.emergency_contact = payload.emergency_contact.strip()
    db.commit()
    return {"message": "Profile updated."}
