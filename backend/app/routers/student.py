from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.auth import require_roles
from app.database import get_db
from app.models import (
    Attendance,
    BoardingRecord,
    BusSupervisor,
    DepartmentSetting,
    Driver,
    EmergencyAlert,
    Incident,
    LostPropertyReport,
    Notification,
    Route,
    RouteStop,
    SeatReservation,
    Student,
    StudentAllocation,
    Trip,
    User,
    Vehicle,
)
from app.routers.common import serialize_route_detail
from app.schemas import EmergencyCreateRequest, IncidentCreate, LostPropertyCreateRequest, ProfileUpdateRequest
from app.services.allocation_service import create_alternative_reservation, find_compatible_vehicles, haversine_m
from app.services.gps_monitoring_service import gps_freshness
from app.services.occupancy_service import compute_vehicle_occupancy
from app.services.ws_manager import fleet_ws

router = APIRouter(prefix="/api/student", tags=["Student Portal"])


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _get_student(db: Session, user: User) -> Student:
    stu = (
        db.query(Student)
        .options(
            joinedload(Student.user),
            joinedload(Student.allocation).joinedload(StudentAllocation.vehicle).joinedload(Vehicle.driver).joinedload(Driver.user),
            joinedload(Student.allocation).joinedload(StudentAllocation.route).joinedload(Route.route_stops).joinedload(RouteStop.stop),
            joinedload(Student.allocation).joinedload(StudentAllocation.pickup_stop),
            joinedload(Student.allocation).joinedload(StudentAllocation.dropoff_stop),
        )
        .filter(Student.user_id == user.id)
        .first()
    )
    if not stu:
        raise HTTPException(status_code=404, detail="Student profile not found.")
    return stu


def _supervisor_contact(db: Session) -> dict:
    sup = db.query(BusSupervisor).options(joinedload(BusSupervisor.user)).first()
    settings = {s.key: s.value for s in db.query(DepartmentSetting).all()}
    return {
        "name": sup.user.full_name if (sup and sup.user) else "Central Control Desk",
        "phone": settings.get("control_room_phone", "+91 884 238 1100"),
        "emergency_phone": settings.get("emergency_helpline", "+91 884 238 1199"),
        "shift": sup.shift if sup else "06:00 – 21:00 IST",
    }


def _assignment_payload(stu: Student, db: Session) -> dict | None:
    alloc = stu.allocation
    if not alloc or not alloc.is_active:
        return None
    v = alloc.vehicle
    r = alloc.route
    occ = compute_vehicle_occupancy(db, v) if v else None
    fresh = gps_freshness(v) if v else None
    trip = (
        db.query(Trip)
        .filter(Trip.vehicle_id == v.id, Trip.service_date == date.today())
        .order_by(Trip.id.desc())
        .first()
    ) if v else None

    eta_min = None
    if v and alloc.pickup_stop and v.last_latitude is not None and v.last_longitude is not None and fresh and fresh["is_live"]:
        dist_km = haversine_m(v.last_latitude, v.last_longitude, alloc.pickup_stop.latitude, alloc.pickup_stop.longitude) / 1000.0
        spd = v.last_speed_kmh if (v.last_speed_kmh and v.last_speed_kmh > 8) else 28.0
        eta_min = max(1, round((dist_km / spd) * 60))

    return {
        "vehicle": {
            "id": v.id,
            "vehicle_code": v.vehicle_code,
            "registration_number": v.registration_number,
            "model": v.model,
            "status": v.status,
            "last_latitude": v.last_latitude,
            "last_longitude": v.last_longitude,
            "last_speed_kmh": v.last_speed_kmh,
            "last_location_at": v.last_location_at.isoformat() if v.last_location_at else None,
            "gps_freshness": fresh,
            "occupancy": occ,
        } if v else None,
        "driver": {
            "name": v.driver.user.full_name,
            "phone": v.driver.user.phone,
            "employee_code": v.driver.employee_code,
        } if (v and v.driver and v.driver.user) else None,
        "route": serialize_route_detail(r, db) if r else None,
        "pickup_stop": {
            "id": alloc.pickup_stop.id,
            "name": alloc.pickup_stop.name,
            "stop_code": alloc.pickup_stop.stop_code,
            "landmark": alloc.pickup_stop.landmark,
        } if alloc.pickup_stop else None,
        "dropoff_stop": {
            "id": alloc.dropoff_stop.id,
            "name": alloc.dropoff_stop.name,
            "stop_code": alloc.dropoff_stop.stop_code,
        } if alloc.dropoff_stop else None,
        "seat_label": alloc.seat_label,
        "reassignment_reason": alloc.reassignment_reason,
        "eta_minutes": eta_min,
        "trip": {
            "id": trip.id,
            "trip_code": trip.trip_code,
            "status": trip.status,
            "direction": trip.direction,
            "delay_minutes": trip.delay_minutes,
            "notes": trip.notes,
        } if trip else None,
    }


@router.get("/dashboard")
def student_dashboard(
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    assignment = _assignment_payload(stu, db)
    records = db.query(Attendance).filter(Attendance.student_id == stu.id).order_by(Attendance.attendance_date.desc()).all()
    total = len(records)
    present = sum(1 for r in records if r.status == "present")
    late = sum(1 for r in records if r.status == "late")
    rate = round(((present + late) / total) * 100, 1) if total else 0.0

    notifs = (
        db.query(Notification)
        .filter(
            (Notification.audience_role.in_(["all", "student"])) &
            ((Notification.target_user_id.is_(None)) | (Notification.target_user_id == current_user.id))
        )
        .order_by(Notification.created_at.desc())
        .limit(5)
        .all()
    )
    active_res = (
        db.query(SeatReservation)
        .options(joinedload(SeatReservation.vehicle))
        .filter(SeatReservation.student_id == stu.id, SeatReservation.status.in_(["reserved", "pending_supervisor"]))
        .order_by(SeatReservation.id.desc())
        .first()
    )

    return {
        "student": {
            "student_code": stu.student_code,
            "full_name": stu.user.full_name,
            "department": stu.department,
            "semester": stu.semester,
            "qr_token": stu.qr_token,
            "qr_expires_at": stu.qr_expires_at.isoformat() if stu.qr_expires_at else None,
            "pass_status": stu.pass_status,
            "fee_paid": stu.fee_paid,
            "is_demo": stu.is_demo,
        },
        "assignment": assignment,
        "supervisor_contact": _supervisor_contact(db),
        "active_reservation": {
            "reservation_code": active_res.reservation_code,
            "vehicle_reg": active_res.vehicle.registration_number if active_res.vehicle else None,
            "status": active_res.status,
            "reason": active_res.reason,
            "expires_at": active_res.expires_at.isoformat(),
        } if active_res else None,
        "attendance_summary": {
            "total": total,
            "present": present,
            "late": late,
            "absent": total - present - late,
            "rate": rate,
        },
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "priority": n.priority,
                "category": n.category,
                "created_at": n.created_at.isoformat(),
                "is_read": n.is_read,
            }
            for n in notifs
        ],
    }


@router.get("/allocations")
def student_seat_allocations(
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    assignment = _assignment_payload(stu, db)
    alloc = stu.allocation
    compat = []
    if alloc and alloc.vehicle:
        compat = find_compatible_vehicles(
            db,
            exclude_vehicle_id=alloc.vehicle_id,
            pickup_stop_id=alloc.pickup_stop_id,
            dropoff_stop_id=alloc.dropoff_stop_id,
            origin_route_id=alloc.route_id,
            min_seats=1,
        )[:4]
    reservations = (
        db.query(SeatReservation)
        .options(joinedload(SeatReservation.vehicle), joinedload(SeatReservation.original_vehicle))
        .filter(SeatReservation.student_id == stu.id)
        .order_by(SeatReservation.created_at.desc())
        .all()
    )
    return {
        "assignment": assignment,
        "compatible_alternatives": compat,
        "reservations": [
            {
                "id": r.id,
                "reservation_code": r.reservation_code,
                "original_bus": r.original_vehicle.registration_number if r.original_vehicle else "—",
                "new_bus": r.vehicle.registration_number if r.vehicle else "—",
                "status": r.status,
                "reason": r.reason,
                "compatibility_score": r.compatibility_score,
                "expires_at": r.expires_at.isoformat(),
                "created_at": r.created_at.isoformat(),
            }
            for r in reservations
        ],
    }


@router.post("/allocations/request-alternative")
async def student_request_alternative(
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    if not stu.allocation or not stu.allocation.vehicle:
        raise HTTPException(status_code=400, detail="No primary bus allocation found.")
    occ = compute_vehicle_occupancy(db, stu.allocation.vehicle)
    result = create_alternative_reservation(
        db,
        student=stu,
        original_vehicle=stu.allocation.vehicle,
        reason=f"Student requested alternative bus ({occ['occupied_seats']}/{occ['total_seats']} occupied on primary bus)",
        actor_user_id=current_user.id,
        auto_reserve=True,
    )
    db.commit()
    await fleet_ws.broadcast("allocation_update", {"student_code": stu.student_code, "result": result})
    return result


@router.get("/attendance")
def student_attendance(
    status: str = Query(""),
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    q = db.query(Attendance).filter(Attendance.student_id == stu.id)
    if status:
        q = q.filter(Attendance.status == status)
    recs = q.order_by(Attendance.attendance_date.desc()).all()
    boardings = db.query(BoardingRecord).filter(BoardingRecord.student_id == stu.id).order_by(BoardingRecord.boarded_at.desc()).limit(20).all()
    return {
        "records": [
            {
                "id": r.id,
                "date": r.attendance_date.isoformat(),
                "direction": r.direction,
                "status": r.status,
                "boarding_stop": r.boarding_stop,
                "exit_stop": r.exit_stop,
                "boarding_time": r.boarding_time.isoformat() if r.boarding_time else None,
                "exit_time": r.exit_time.isoformat() if r.exit_time else None,
                "remarks": r.remarks,
            }
            for r in recs
        ],
        "qr_scans": [
            {
                "id": b.id,
                "method": b.scan_method,
                "boarding_stop": b.boarding_stop_name,
                "boarded_at": b.boarded_at.isoformat(),
                "exit_stop": b.exit_stop_name,
                "exited_at": b.exited_at.isoformat() if b.exited_at else None,
                "status": b.status,
                "is_verified": b.is_verified,
            }
            for b in boardings
        ],
    }


@router.get("/notifications")
def student_notifications(
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    items = (
        db.query(Notification)
        .filter(
            (Notification.audience_role.in_(["all", "student"])) &
            ((Notification.target_user_id.is_(None)) | (Notification.target_user_id == current_user.id))
        )
        .order_by(Notification.created_at.desc())
        .all()
    )
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "priority": n.priority,
            "category": n.category,
            "created_at": n.created_at.isoformat(),
            "is_read": n.is_read,
        }
        for n in items
    ]


@router.get("/reports")
def student_reports_overview(
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    incidents = db.query(Incident).filter(Incident.reported_by_user_id == current_user.id).order_by(Incident.created_at.desc()).all()
    lost = db.query(LostPropertyReport).filter(LostPropertyReport.student_id == stu.id).order_by(LostPropertyReport.created_at.desc()).all()
    emergencies = db.query(EmergencyAlert).filter(EmergencyAlert.triggered_by_user_id == current_user.id).order_by(EmergencyAlert.created_at.desc()).all()
    return {
        "supervisor_contact": _supervisor_contact(db),
        "incidents": [
            {
                "id": i.id,
                "incident_code": i.incident_code,
                "category": i.category,
                "title": i.title,
                "severity": i.severity,
                "status": i.status,
                "is_confidential": i.is_confidential,
                "resolution_notes": i.resolution_notes,
                "created_at": i.created_at.isoformat(),
            }
            for i in incidents
        ],
        "lost_property": [
            {
                "id": lp.id,
                "report_code": lp.report_code,
                "item_name": lp.item_name,
                "description": lp.description,
                "lost_date": lp.lost_date.isoformat(),
                "status": lp.status,
                "supervisor_note": lp.supervisor_note,
            }
            for lp in lost
        ],
        "emergencies": [
            {
                "id": e.id,
                "alert_code": e.alert_code,
                "alert_type": e.alert_type,
                "message": e.message,
                "status": e.status,
                "response_note": e.response_note,
                "created_at": e.created_at.isoformat(),
            }
            for e in emergencies
        ],
    }


@router.post("/report-problem", status_code=201)
def student_report_problem(
    payload: IncidentCreate,
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    num = db.query(Incident).count() + 101
    code = f"INC-{date.today().year}-{num:03d}"
    inc = Incident(
        incident_code=code,
        reported_by_user_id=current_user.id,
        reported_by_role="student",
        vehicle_id=payload.vehicle_id or (stu.allocation.vehicle_id if stu.allocation else None),
        route_id=payload.route_id or (stu.allocation.route_id if stu.allocation else None),
        category=payload.category,
        severity=payload.severity,
        title=payload.title.strip(),
        description=payload.description.strip(),
        location_note=payload.location_note,
        is_confidential=payload.is_confidential,
        status="open",
    )
    db.add(inc)
    db.add(Notification(
        title=f"{'Confidential ' if payload.is_confidential else ''}Student Report — {code}",
        message=f"Category: {payload.category}. {payload.title}",
        audience_role="supervisor",
        priority="critical" if payload.severity == "critical" else "warning",
        category=payload.category,
        created_by_user_id=current_user.id,
    ))
    db.commit()
    return {"id": inc.id, "incident_code": code, "status": "open"}


@router.post("/lost-property", status_code=201)
def student_lost_property(
    payload: LostPropertyCreateRequest,
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    num = db.query(LostPropertyReport).count() + 1
    code = f"LP-{date.today().year}-{num:03d}"
    lp = LostPropertyReport(
        report_code=code,
        student_id=stu.id,
        vehicle_id=payload.vehicle_id or (stu.allocation.vehicle_id if stu.allocation else None),
        item_name=payload.item_name.strip(),
        description=payload.description.strip(),
        lost_date=payload.lost_date or date.today(),
        status="open",
    )
    db.add(lp)
    db.commit()
    return {"id": lp.id, "report_code": code, "status": "open"}


@router.post("/emergency", status_code=201)
async def student_trigger_emergency(
    payload: EmergencyCreateRequest,
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    num = db.query(EmergencyAlert).count() + 1
    code = f"SOS-{date.today().year}-{num:03d}"
    alert = EmergencyAlert(
        alert_code=code,
        triggered_by_user_id=current_user.id,
        triggered_by_role="student",
        vehicle_id=stu.allocation.vehicle_id if stu.allocation else None,
        route_id=stu.allocation.route_id if stu.allocation else None,
        alert_type=payload.alert_type,
        message=payload.message.strip(),
        location_note=payload.location_note,
        latitude=payload.latitude,
        longitude=payload.longitude,
        status="active",
    )
    db.add(alert)
    db.add(Notification(
        title=f"CRITICAL SOS ALERT — {code}",
        message=f"Student {current_user.full_name} ({stu.student_code}) triggered {payload.alert_type.upper()}: {payload.message}",
        audience_role="supervisor",
        priority="critical",
        category="emergency",
        created_by_user_id=current_user.id,
    ))
    db.commit()
    await fleet_ws.broadcast("alert_created", {"type": "emergency", "code": code, "message": payload.message})
    return {"id": alert.id, "alert_code": code, "status": "active"}


@router.get("/profile")
def student_profile(
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    return {
        "full_name": stu.user.full_name,
        "email": stu.user.email,
        "phone": stu.user.phone,
        "student_code": stu.student_code,
        "qr_token": stu.qr_token,
        "qr_expires_at": stu.qr_expires_at.isoformat() if stu.qr_expires_at else None,
        "department": stu.department,
        "semester": stu.semester,
        "academic_year": stu.academic_year,
        "guardian_name": stu.guardian_name,
        "guardian_phone": stu.guardian_phone,
        "address": stu.address,
        "pass_status": stu.pass_status,
        "fee_paid": stu.fee_paid,
        "annual_fee": stu.annual_fee,
    }


@router.put("/profile")
def update_student_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    stu = _get_student(db, current_user)
    if payload.full_name:
        stu.user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        stu.user.phone = payload.phone.strip()
    if payload.guardian_name is not None:
        stu.guardian_name = payload.guardian_name.strip()
    if payload.guardian_phone is not None:
        stu.guardian_phone = payload.guardian_phone.strip()
    if payload.address is not None:
        stu.address = payload.address.strip()
    db.commit()
    return {"message": "Profile updated successfully."}
