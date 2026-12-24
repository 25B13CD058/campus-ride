from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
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
    LostPropertyReport,
    Notification,
    Route,
    RouteStop,
    SeatReservation,
    Stop,
    Student,
    StudentAllocation,
    SupervisorAction,
    Trip,
    User,
    Vehicle,
    VehicleMaintenance,
)
from app.routers.common import serialize_route_detail
from app.schemas import (
    AllocationCreateRequest,
    BreakdownReplaceRequest,
    DriverMessageRequest,
    EmergencyActionRequest,
    IncidentActionRequest,
    ManualBoardingRequest,
    NotificationCreateRequest,
    ReservationReviewRequest,
    VehicleCreate,
    VehicleUpdate,
)
from app.services.allocation_service import find_compatible_vehicles
from app.services.gps_monitoring_service import gps_freshness, process_gps_update
from app.services.occupancy_service import compute_vehicle_occupancy
from app.services.qr_service import process_qr_boarding
from app.services.ws_manager import fleet_ws

router = APIRouter(prefix="/api/supervisor", tags=["Bus Supervisor Control Portal"])


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _log_action(db: Session, user: User, action_type: str, target_entity: str, target_id: int | None, summary: str, reason: str | None = None):
    sup = db.query(BusSupervisor).filter(BusSupervisor.user_id == user.id).first()
    db.add(SupervisorAction(
        supervisor_id=sup.id if sup else None,
        actor_user_id=user.id,
        action_type=action_type,
        target_entity=target_entity,
        target_id=target_id,
        summary=summary,
        reason=reason,
    ))


def _serialize_fleet_item(v: Vehicle, db: Session) -> dict:
    occ = compute_vehicle_occupancy(db, v)
    fresh = gps_freshness(v)
    route = v.routes[0] if v.routes else None
    trip = (
        db.query(Trip)
        .options(joinedload(Trip.current_stop))
        .filter(Trip.vehicle_id == v.id, Trip.service_date == date.today())
        .order_by(Trip.id.desc())
        .first()
    )
    active_incidents = (
        db.query(Incident)
        .filter(Incident.vehicle_id == v.id, Incident.status.in_(["open", "acknowledged", "investigating"]))
        .count()
    )
    active_emerg = (
        db.query(EmergencyAlert)
        .filter(EmergencyAlert.vehicle_id == v.id, EmergencyAlert.status.in_(["active", "acknowledged"]))
        .count()
    )
    return {
        "id": v.id,
        "vehicle_code": v.vehicle_code,
        "registration_number": v.registration_number,
        "model": v.model,
        "fuel_type": v.fuel_type,
        "status": v.status,
        "driver_id": v.driver_id,
        "driver_name": v.driver.user.full_name if (v.driver and v.driver.user) else "Unassigned",
        "driver_phone": v.driver.user.phone if (v.driver and v.driver.user) else None,
        "driver_code": v.driver.employee_code if v.driver else None,
        "route_id": route.id if route else None,
        "route_code": route.route_code if route else "Standby",
        "route_name": route.name if route else "Reserve / Unassigned",
        "stops": [
            {
                "id": rs.stop.id,
                "name": rs.stop.name,
                "latitude": rs.stop.latitude,
                "longitude": rs.stop.longitude,
                "sequence_order": rs.sequence_order,
            }
            for rs in (sorted(route.route_stops, key=lambda x: x.sequence_order) if route else [])
        ],
        "latitude": v.last_latitude,
        "longitude": v.last_longitude,
        "speed_kmh": v.last_speed_kmh,
        "last_location_at": v.last_location_at.isoformat() if v.last_location_at else None,
        "gps_source": v.gps_source,
        "gps_freshness": fresh,
        "occupancy": occ,
        "odometer_km": v.odometer_km,
        "monthly_operating_cost": v.monthly_operating_cost,
        "trip": {
            "id": trip.id,
            "trip_code": trip.trip_code,
            "status": trip.status,
            "delay_minutes": trip.delay_minutes,
            "current_stop_name": trip.current_stop.name if trip.current_stop else "—",
            "notes": trip.notes,
        } if trip else None,
        "active_incidents": active_incidents,
        "active_emergencies": active_emerg,
        "is_demo": v.is_demo,
    }


@router.get("/command-dashboard")
def command_dashboard(
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    vehicles = (
        db.query(Vehicle)
        .options(
            joinedload(Vehicle.driver).joinedload(Driver.user),
            joinedload(Vehicle.routes).joinedload(Route.route_stops).joinedload(RouteStop.stop),
        )
        .order_by(Vehicle.vehicle_code.asc())
        .all()
    )
    fleet = [_serialize_fleet_item(v, db) for v in vehicles]

    kpis = {
        "total_buses": len(fleet),
        "active_buses": sum(1 for f in fleet if f["status"] == "active"),
        "travelling": sum(1 for f in fleet if f["trip"] and f["trip"]["status"] in ("in_progress", "delayed", "deviated")),
        "delayed": sum(1 for f in fleet if f["trip"] and f["trip"]["status"] == "delayed"),
        "unexpected_stops": sum(1 for f in fleet if f["trip"] and f["trip"]["status"] == "stopped_unexpected"),
        "gps_unavailable": sum(1 for f in fleet if not f["gps_freshness"]["is_live"]),
        "full_buses": sum(1 for f in fleet if f["occupancy"]["occupancy_status"] == "full"),
        "available_buses": sum(1 for f in fleet if f["occupancy"]["available_seats"] > 0 and f["status"] in ("active", "reserve")),
        "active_incidents": db.query(Incident).filter(Incident.status.in_(["open", "acknowledged", "investigating"])).count(),
        "pending_reassignments": db.query(SeatReservation).filter(SeatReservation.status.in_(["reserved", "pending_supervisor"])).count(),
        "active_emergencies": db.query(EmergencyAlert).filter(EmergencyAlert.status.in_(["active", "acknowledged"])).count(),
    }

    recent_incidents = (
        db.query(Incident)
        .options(joinedload(Incident.vehicle), joinedload(Incident.route))
        .order_by(Incident.created_at.desc())
        .limit(8)
        .all()
    )
    actions = db.query(SupervisorAction).order_by(SupervisorAction.created_at.desc()).limit(6).all()

    return {
        "kpis": kpis,
        "fleet": fleet,
        "recent_incidents": [
            {
                "id": i.id,
                "incident_code": i.incident_code,
                "category": i.category,
                "severity": i.severity,
                "title": i.title,
                "vehicle_reg": i.vehicle.registration_number if i.vehicle else "—",
                "route_code": i.route.route_code if i.route else "—",
                "status": i.status,
                "metric_value": i.metric_value,
                "created_at": i.created_at.isoformat(),
            }
            for i in recent_incidents
        ],
        "recent_actions": [
            {
                "id": a.id,
                "action_type": a.action_type,
                "summary": a.summary,
                "reason": a.reason,
                "created_at": a.created_at.isoformat(),
            }
            for a in actions
        ],
    }


@router.get("/fleet-map")
def fleet_map(
    filter_by: str = Query("all"),
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    vehicles = (
        db.query(Vehicle)
        .options(
            joinedload(Vehicle.driver).joinedload(Driver.user),
            joinedload(Vehicle.routes).joinedload(Route.route_stops).joinedload(RouteStop.stop),
        )
        .order_by(Vehicle.vehicle_code.asc())
        .all()
    )
    items = [_serialize_fleet_item(v, db) for v in vehicles]
    if filter_by == "active":
        items = [i for i in items if i["status"] == "active"]
    elif filter_by == "delayed":
        items = [i for i in items if i["trip"] and i["trip"]["status"] == "delayed"]
    elif filter_by == "stopped":
        items = [i for i in items if i["trip"] and i["trip"]["status"] == "stopped_unexpected"]
    elif filter_by == "full":
        items = [i for i in items if i["occupancy"]["occupancy_status"] == "full"]
    elif filter_by == "gps_offline":
        items = [i for i in items if not i["gps_freshness"]["is_live"]]
    elif filter_by == "emergency":
        items = [i for i in items if i["active_emergencies"] > 0 or i["status"] == "breakdown"]
    return {"items": items, "count": len(items)}


# ---------------- VEHICLES CRUD ----------------
@router.get("/vehicles")
def list_vehicles(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    vehicles = (
        db.query(Vehicle)
        .options(
            joinedload(Vehicle.driver).joinedload(Driver.user),
            joinedload(Vehicle.routes).joinedload(Route.route_stops).joinedload(RouteStop.stop),
        )
        .order_by(Vehicle.vehicle_code.asc())
        .all()
    )
    return [_serialize_fleet_item(v, db) for v in vehicles]


@router.post("/vehicles", status_code=201)
def create_vehicle(
    payload: VehicleCreate,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    if db.query(Vehicle).filter(Vehicle.registration_number == payload.registration_number.strip().upper()).first():
        raise HTTPException(status_code=409, detail="Vehicle registration number already exists.")
    v = Vehicle(
        vehicle_code=payload.vehicle_code.strip().upper(),
        registration_number=payload.registration_number.strip().upper(),
        model=payload.model.strip(),
        total_seats=payload.total_seats,
        baseline_occupied=payload.baseline_occupied,
        manufacture_year=payload.manufacture_year,
        fuel_type=payload.fuel_type,
        status=payload.status,
        driver_id=payload.driver_id,
        nearly_full_threshold_pct=payload.nearly_full_threshold_pct,
        odometer_km=payload.odometer_km,
        monthly_operating_cost=payload.monthly_operating_cost,
        is_demo=False,
    )
    db.add(v)
    db.flush()
    _log_action(db, current_user, "create_vehicle", "vehicle", v.id, f"Registered vehicle {v.registration_number}")
    db.commit()
    db.refresh(v)
    return _serialize_fleet_item(v, db)


@router.put("/vehicles/{vehicle_id}")
def update_vehicle(
    vehicle_id: int,
    payload: VehicleUpdate,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    v = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    for k, val in payload.model_dump(exclude_unset=True).items():
        setattr(v, k, val)
    _log_action(db, current_user, "update_vehicle", "vehicle", v.id, f"Updated vehicle {v.registration_number}")
    db.commit()
    db.refresh(v)
    return _serialize_fleet_item(v, db)


@router.get("/drivers")
def list_drivers(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    drvs = db.query(Driver).options(joinedload(Driver.user), joinedload(Driver.assigned_vehicle)).order_by(Driver.employee_code.asc()).all()
    return [
        {
            "id": d.id,
            "employee_code": d.employee_code,
            "full_name": d.user.full_name,
            "phone": d.user.phone,
            "license_number": d.license_number,
            "license_expiry": d.license_expiry.isoformat(),
            "status": d.status,
            "assigned_vehicle": d.assigned_vehicle.registration_number if d.assigned_vehicle else None,
        }
        for d in drvs
    ]


@router.get("/students")
def list_students(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    stus = (
        db.query(Student)
        .options(
            joinedload(Student.user),
            joinedload(Student.allocation).joinedload(StudentAllocation.vehicle),
            joinedload(Student.allocation).joinedload(StudentAllocation.route),
            joinedload(Student.allocation).joinedload(StudentAllocation.pickup_stop),
        )
        .order_by(Student.student_code.asc())
        .all()
    )
    return [
        {
            "id": s.id,
            "student_code": s.student_code,
            "full_name": s.user.full_name,
            "department": s.department,
            "qr_token": s.qr_token,
            "pass_status": s.pass_status,
            "vehicle_reg": s.allocation.vehicle.registration_number if (s.allocation and s.allocation.vehicle) else None,
            "route_code": s.allocation.route.route_code if (s.allocation and s.allocation.route) else None,
            "pickup_stop": s.allocation.pickup_stop.name if (s.allocation and s.allocation.pickup_stop) else None,
        }
        for s in stus
    ]


# ---------------- ALLOCATIONS & SMART RESERVATIONS ----------------
@router.get("/reservations")
def list_reservations(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    items = (
        db.query(SeatReservation)
        .options(
            joinedload(SeatReservation.student).joinedload(Student.user),
            joinedload(SeatReservation.vehicle),
            joinedload(SeatReservation.original_vehicle),
        )
        .order_by(SeatReservation.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "reservation_code": r.reservation_code,
            "student_code": r.student.student_code,
            "student_name": r.student.user.full_name,
            "original_vehicle": r.original_vehicle.registration_number if r.original_vehicle else "—",
            "recommended_vehicle": r.vehicle.registration_number if r.vehicle else "—",
            "vehicle_id": r.vehicle_id,
            "compatibility_score": r.compatibility_score,
            "status": r.status,
            "reason": r.reason,
            "review_note": r.review_note,
            "expires_at": r.expires_at.isoformat(),
            "created_at": r.created_at.isoformat(),
        }
        for r in items
    ]


@router.post("/reservations/{res_id}/review")
async def review_reservation(
    res_id: int,
    payload: ReservationReviewRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    res = db.query(SeatReservation).options(joinedload(SeatReservation.student).joinedload(Student.user)).filter(SeatReservation.id == res_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Reservation not found.")

    target_vid = payload.override_vehicle_id if (payload.decision == "override" and payload.override_vehicle_id) else res.vehicle_id
    target_v = db.query(Vehicle).filter(Vehicle.id == target_vid).first()
    if not target_v:
        raise HTTPException(status_code=404, detail="Target vehicle not found.")

    if payload.decision == "reject":
        res.status = "rejected"
    else:
        occ = compute_vehicle_occupancy(db, target_v)
        if payload.decision == "override" and occ["available_seats"] < 1:
            raise HTTPException(status_code=409, detail=f"Cannot override to {target_v.registration_number}: bus has 0 available seats.")
        res.status = "approved"
        res.vehicle_id = target_vid
        alloc = res.student.allocation
        if alloc:
            alloc.reassigned_from_vehicle_id = alloc.vehicle_id
            alloc.vehicle_id = target_vid
            alloc.reassignment_reason = payload.reason
        db.add(Notification(
            title=f"Reassignment {res.status.title()} — {target_v.registration_number}",
            message=f"Supervisor {current_user.full_name} {res.status} your seat on {target_v.registration_number}. Reason: {payload.reason}",
            audience_role="student",
            target_user_id=res.student.user_id,
            priority="warning",
            category="allocation",
            created_by_user_id=current_user.id,
        ))

    res.reviewed_by_user_id = current_user.id
    res.review_note = payload.reason
    _log_action(db, current_user, f"{payload.decision}_reassignment", "reservation", res.id, f"{payload.decision.title()} {res.reservation_code} -> {target_v.registration_number}", payload.reason)
    db.commit()
    await fleet_ws.broadcast("allocation_update", {"reservation_code": res.reservation_code, "status": res.status})
    return {"id": res.id, "status": res.status}


@router.get("/boardings")
def list_boardings(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    recs = (
        db.query(BoardingRecord)
        .options(joinedload(BoardingRecord.student).joinedload(Student.user), joinedload(BoardingRecord.trip))
        .order_by(BoardingRecord.boarded_at.desc())
        .limit(60)
        .all()
    )
    return [
        {
            "id": b.id,
            "student_code": b.student.student_code,
            "student_name": b.student.user.full_name,
            "trip_code": b.trip.trip_code if b.trip else "—",
            "method": b.scan_method,
            "boarding_stop": b.boarding_stop_name,
            "boarded_at": b.boarded_at.isoformat(),
            "exit_stop": b.exit_stop_name,
            "exited_at": b.exited_at.isoformat() if b.exited_at else None,
            "status": b.status,
            "is_verified": b.is_verified,
            "notes": b.notes,
        }
        for b in recs
    ]


@router.post("/manual-boarding")
async def supervisor_manual_boarding(
    payload: ManualBoardingRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    stu = db.query(Student).filter(Student.id == payload.student_id).first()
    trip = db.query(Trip).options(joinedload(Trip.vehicle)).filter(Trip.id == payload.trip_id).first()
    if not stu or not trip:
        raise HTTPException(status_code=404, detail="Student or trip not found.")
    result = process_qr_boarding(
        db=db,
        qr_token=stu.qr_token,
        trip=trip,
        vehicle=trip.vehicle,
        actor_user_id=current_user.id,
        mode=payload.mode,
        stop_id=payload.stop_id,
        scan_method="manual_supervisor",
        override_note=f"Manual supervisor approval: {payload.reason}",
    )
    _log_action(db, current_user, "manual_boarding", "trip", trip.id, f"Manual {payload.mode} for {stu.student_code} on {trip.trip_code}", payload.reason)
    db.commit()
    return result


# ---------------- INCIDENTS, UNEXPECTED STOPS, DEVIATIONS, BREAKDOWNS ----------------
@router.get("/incidents")
def list_incidents(
    category: str = Query(""),
    status: str = Query(""),
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    q = db.query(Incident).options(
        joinedload(Incident.vehicle),
        joinedload(Incident.replacement_vehicle),
        joinedload(Incident.route),
        joinedload(Incident.reported_by),
    )
    if category:
        q = q.filter(Incident.category == category)
    if status:
        q = q.filter(Incident.status == status)
    items = q.order_by(Incident.created_at.desc()).all()
    return [
        {
            "id": i.id,
            "incident_code": i.incident_code,
            "category": i.category,
            "subtype": i.subtype,
            "severity": i.severity,
            "title": i.title,
            "description": i.description,
            "vehicle_id": i.vehicle_id,
            "vehicle_reg": i.vehicle.registration_number if i.vehicle else "—",
            "replacement_reg": i.replacement_vehicle.registration_number if i.replacement_vehicle else None,
            "route_code": i.route.route_code if i.route else "—",
            "latitude": i.latitude,
            "longitude": i.longitude,
            "location_note": i.location_note,
            "metric_value": i.metric_value,
            "is_confidential": i.is_confidential,
            "status": i.status,
            "resolution_notes": i.resolution_notes,
            "reported_by": "Confidential Student" if i.is_confidential else (i.reported_by.full_name if i.reported_by else "Automated Monitor"),
            "reported_by_role": i.reported_by_role,
            "created_at": i.created_at.isoformat(),
        }
        for i in items
    ]


@router.patch("/incidents/{incident_id}")
async def act_on_incident(
    incident_id: int,
    payload: IncidentActionRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    inc = db.query(Incident).options(joinedload(Incident.vehicle)).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    inc.status = payload.status
    if payload.resolution_notes is not None:
        inc.resolution_notes = payload.resolution_notes
    if payload.status == "resolved":
        inc.resolved_at = utcnow()
    if payload.driver_instruction and inc.vehicle:
        db.add(Notification(
            title=f"Supervisor Instruction — {inc.vehicle.registration_number}",
            message=payload.driver_instruction,
            audience_role="driver",
            priority="warning",
            category="instruction",
            created_by_user_id=current_user.id,
        ))
    _log_action(db, current_user, "incident_action", "incident", inc.id, f"Marked {inc.incident_code} as {payload.status}", payload.resolution_notes)
    db.commit()
    await fleet_ws.broadcast("alert_created", {"type": "incident_update", "code": inc.incident_code, "status": inc.status})
    return {"id": inc.id, "status": inc.status}


@router.get("/breakdowns/{incident_id}/replacements")
def breakdown_candidates(
    incident_id: int,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Breakdown incident not found.")
    affected = db.query(StudentAllocation).filter(StudentAllocation.vehicle_id == inc.vehicle_id, StudentAllocation.is_active.is_(True)).count() if inc.vehicle_id else 0
    candidates = find_compatible_vehicles(
        db,
        exclude_vehicle_id=inc.vehicle_id,
        origin_route_id=inc.route_id,
        min_seats=1,
    )
    return {"affected_students": affected, "candidates": candidates}


@router.post("/breakdowns/{incident_id}/replace")
async def approve_breakdown_replacement(
    incident_id: int,
    payload: BreakdownReplaceRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    inc = db.query(Incident).options(joinedload(Incident.vehicle)).filter(Incident.id == incident_id).first()
    if not inc or not inc.vehicle_id:
        raise HTTPException(status_code=404, detail="Breakdown incident with vehicle not found.")
    rep_v = db.query(Vehicle).filter(Vehicle.id == payload.replacement_vehicle_id).first()
    if not rep_v:
        raise HTTPException(status_code=404, detail="Replacement vehicle not found.")
    if rep_v.id == inc.vehicle_id:
        raise HTTPException(status_code=400, detail="Replacement vehicle must be different from the broken-down bus.")

    affected_allocs = (
        db.query(StudentAllocation)
        .options(joinedload(StudentAllocation.student).joinedload(Student.user))
        .filter(StudentAllocation.vehicle_id == inc.vehicle_id, StudentAllocation.is_active.is_(True))
        .all()
    )

    rep_occ = compute_vehicle_occupancy(db, rep_v)
    if len(affected_allocs) > rep_occ["available_seats"] and rep_v.status != "reserve":
        raise HTTPException(
            status_code=409,
            detail=f"Replacement bus {rep_v.registration_number} only has {rep_occ['available_seats']} free seats for {len(affected_allocs)} affected students.",
        )

    for alloc in affected_allocs:
        alloc.reassigned_from_vehicle_id = inc.vehicle_id
        alloc.vehicle_id = rep_v.id
        alloc.reassignment_reason = f"Breakdown replacement ({inc.incident_code}): {payload.reason}"
        if payload.notify_students:
            db.add(Notification(
                title=f"Replacement Bus Assigned — {rep_v.registration_number}",
                message=f"Due to a breakdown on {inc.vehicle.registration_number}, your service has been moved to {rep_v.registration_number}. {payload.reason}",
                audience_role="student",
                target_user_id=alloc.student.user_id,
                priority="critical",
                category="breakdown",
                created_by_user_id=current_user.id,
            ))

    inc.replacement_vehicle_id = rep_v.id
    inc.status = "resolved"
    inc.resolution_notes = f"Dispatched replacement {rep_v.registration_number}. {payload.reason}"
    inc.resolved_at = utcnow()
    if rep_v.status == "reserve":
        rep_v.status = "active"
    if inc.trip_id:
        trip = db.query(Trip).filter(Trip.id == inc.trip_id).first()
        if trip:
            trip.status = "cancelled"
            trip.notes = f"Replaced by {rep_v.registration_number} ({inc.incident_code})."

    db.add(Notification(
        title=f"Replacement Dispatch — {rep_v.registration_number}",
        message=f"Assigned to cover broken-down bus {inc.vehicle.registration_number} ({len(affected_allocs)} student(s) moved).",
        audience_role="driver",
        priority="critical",
        category="breakdown",
        created_by_user_id=current_user.id,
    ))
    _log_action(db, current_user, "replace_vehicle", "incident", inc.id, f"Replaced {inc.vehicle.registration_number} with {rep_v.registration_number}", payload.reason)
    db.commit()
    await fleet_ws.broadcast("allocation_update", {"breakdown_replaced": inc.incident_code, "replacement": rep_v.registration_number})
    return {"reassigned_count": len(affected_allocs), "replacement_vehicle": rep_v.registration_number, "status": "resolved"}


# ---------------- EMERGENCIES, COMMS, NOTIFICATIONS, AUDIT ----------------
@router.get("/emergencies")
def list_emergencies(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    items = db.query(EmergencyAlert).options(joinedload(EmergencyAlert.triggered_by), joinedload(EmergencyAlert.vehicle)).order_by(EmergencyAlert.created_at.desc()).all()
    return [
        {
            "id": e.id,
            "alert_code": e.alert_code,
            "alert_type": e.alert_type,
            "message": e.message,
            "triggered_by": e.triggered_by.full_name if e.triggered_by else "Unknown",
            "triggered_by_role": e.triggered_by_role,
            "vehicle_reg": e.vehicle.registration_number if e.vehicle else "—",
            "location_note": e.location_note,
            "status": e.status,
            "response_note": e.response_note,
            "created_at": e.created_at.isoformat(),
        }
        for e in items
    ]


@router.patch("/emergencies/{alert_id}")
def act_on_emergency(
    alert_id: int,
    payload: EmergencyActionRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    e = db.query(EmergencyAlert).filter(EmergencyAlert.id == alert_id).first()
    if not e:
        raise HTTPException(status_code=404, detail="Emergency alert not found.")
    e.status = payload.status
    e.response_note = payload.response_note
    if payload.status == "acknowledged":
        e.acknowledged_at = utcnow()
    if payload.status == "resolved":
        e.resolved_at = utcnow()
    _log_action(db, current_user, "emergency_response", "emergency", e.id, f"Marked {e.alert_code} as {payload.status}", payload.response_note)
    db.commit()
    return {"id": e.id, "status": e.status}


@router.post("/driver-message")
def send_driver_message(
    payload: DriverMessageRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    v = db.query(Vehicle).options(joinedload(Vehicle.driver)).filter(Vehicle.id == payload.vehicle_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    n = Notification(
        title=f"[{v.registration_number}] {payload.title}",
        message=payload.message,
        audience_role="driver",
        target_user_id=v.driver.user_id if v.driver else None,
        priority=payload.priority,
        category="instruction",
        created_by_user_id=current_user.id,
    )
    db.add(n)
    _log_action(db, current_user, "driver_message", "vehicle", v.id, f"Sent instruction to {v.registration_number}: {payload.title}")
    db.commit()
    return {"sent": True}


@router.get("/notifications")
def list_notifications(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    items = db.query(Notification).order_by(Notification.created_at.desc()).limit(60).all()
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "audience_role": n.audience_role,
            "priority": n.priority,
            "category": n.category,
            "created_at": n.created_at.isoformat(),
        }
        for n in items
    ]


@router.post("/notifications", status_code=201)
def create_notification(
    payload: NotificationCreateRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    n = Notification(
        title=payload.title.strip(),
        message=payload.message.strip(),
        audience_role=payload.audience_role,
        priority=payload.priority,
        category=payload.category,
        created_by_user_id=current_user.id,
    )
    db.add(n)
    _log_action(db, current_user, "broadcast_notification", "notification", None, f"Broadcast '{n.title}' to {n.audience_role}")
    db.commit()
    return {"id": n.id}


@router.get("/audit-log")
def get_audit_log(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    items = db.query(SupervisorAction).order_by(SupervisorAction.created_at.desc()).limit(60).all()
    return [
        {
            "id": a.id,
            "action_type": a.action_type,
            "target_entity": a.target_entity,
            "summary": a.summary,
            "reason": a.reason,
            "created_at": a.created_at.isoformat(),
        }
        for a in items
    ]


@router.get("/reports")
def supervisor_reports(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    routes = db.query(Route).options(joinedload(Route.route_stops), joinedload(Route.assigned_vehicle), joinedload(Route.allocations)).all()
    lost = db.query(LostPropertyReport).options(joinedload(LostPropertyReport.student).joinedload(Student.user), joinedload(LostPropertyReport.vehicle)).order_by(LostPropertyReport.created_at.desc()).all()
    return {
        "routes": [
            {
                "route_code": r.route_code,
                "name": r.name,
                "vehicle_reg": r.assigned_vehicle.registration_number if r.assigned_vehicle else "Unassigned",
                "stops": len(r.route_stops),
                "allocated": len(r.allocations),
                "occupancy": compute_vehicle_occupancy(db, r.assigned_vehicle) if r.assigned_vehicle else None,
            }
            for r in routes
        ],
        "lost_property": [
            {
                "report_code": lp.report_code,
                "student_name": lp.student.user.full_name,
                "vehicle_reg": lp.vehicle.registration_number if lp.vehicle else "—",
                "item_name": lp.item_name,
                "lost_date": lp.lost_date.isoformat(),
                "status": lp.status,
            }
            for lp in lost
        ],
    }


@router.get("/active-trips")
def active_trips(current_user: User = Depends(require_roles("supervisor")), db: Session = Depends(get_db)):
    trips = (
        db.query(Trip)
        .options(joinedload(Trip.vehicle), joinedload(Trip.route), joinedload(Trip.driver).joinedload(Driver.user), joinedload(Trip.current_stop))
        .order_by(Trip.service_date.desc(), Trip.id.desc())
        .limit(40)
        .all()
    )
    return [
        {
            "id": t.id,
            "trip_code": t.trip_code,
            "vehicle_reg": t.vehicle.registration_number if t.vehicle else "—",
            "route_code": t.route.route_code if t.route else "—",
            "driver_name": t.driver.user.full_name if (t.driver and t.driver.user) else "—",
            "direction": t.direction,
            "status": t.status,
            "current_stop": t.current_stop.name if t.current_stop else "—",
            "delay_minutes": t.delay_minutes,
            "gps_sharing_active": t.gps_sharing_active,
            "reconciled": t.reconciled,
            "notes": t.notes,
        }
        for t in trips
    ]
