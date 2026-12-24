import json
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session, joinedload

from app.models import (
    BoardingRecord,
    Incident,
    Notification,
    RedistributionPlan,
    Route,
    SeatReservation,
    Student,
    StudentAllocation,
    SupervisorAction,
    Trip,
    Vehicle,
)
from app.services.allocation_service import find_compatible_vehicles
from app.services.occupancy_service import compute_vehicle_occupancy


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def generate_redistribution_plan(
    db: Session,
    source_vehicle: Vehicle,
    disruption_type: str = "breakdown",
    incident_id: int | None = None,
    additional_waiting_student_ids: list[int] | None = None,
) -> dict:
    """Builds a transparent multi-bus passenger redistribution plan.
    Identifies students onboard + waiting to board, distributes them across MULTIPLE
    compatible operational buses without EVER exceeding any bus's remaining capacity,
    and explicitly flags any shortage for manual supervisor intervention.
    """
    active_trip = (
        db.query(Trip)
        .filter(Trip.vehicle_id == source_vehicle.id, Trip.status.in_(["in_progress", "delayed", "stopped_unexpected", "deviated", "breakdown"]))
        .order_by(Trip.id.desc())
        .first()
    )

    onboard_ids = set()
    if active_trip:
        for br in db.query(BoardingRecord).filter(
            BoardingRecord.trip_id == active_trip.id,
            BoardingRecord.status.in_(["boarded", "pending_verification"]),
        ).all():
            onboard_ids.add(br.student_id)

    allocs = (
        db.query(StudentAllocation)
        .options(
            joinedload(StudentAllocation.student).joinedload(Student.user),
            joinedload(StudentAllocation.pickup_stop),
            joinedload(StudentAllocation.dropoff_stop),
        )
        .filter(StudentAllocation.vehicle_id == source_vehicle.id, StudentAllocation.is_active.is_(True))
        .all()
    )

    # Combine allocated + onboard + any explicitly passed waiting students
    affected_map = {}
    for a in allocs:
        affected_map[a.student_id] = {
            "student_id": a.student_id,
            "student_code": a.student.student_code,
            "full_name": a.student.user.full_name,
            "pickup_stop_id": a.pickup_stop_id,
            "pickup_stop_name": a.pickup_stop.name if a.pickup_stop else "Scheduled Stop",
            "dropoff_stop_id": a.dropoff_stop_id,
            "route_id": a.route_id,
            "board_state": "onboard" if a.student_id in onboard_ids else "waiting",
        }
    if additional_waiting_student_ids:
        for sid in additional_waiting_student_ids:
            if sid not in affected_map:
                stu = db.query(Student).options(joinedload(Student.user)).filter(Student.id == sid).first()
                if stu:
                    affected_map[sid] = {
                        "student_id": sid,
                        "student_code": stu.student_code,
                        "full_name": stu.user.full_name,
                        "pickup_stop_id": None,
                        "pickup_stop_name": "Pending pickup",
                        "dropoff_stop_id": None,
                        "route_id": active_trip.route_id if active_trip else None,
                        "board_state": "waiting",
                    }

    affected_list = list(affected_map.values())
    origin_route_id = active_trip.route_id if active_trip else (allocs[0].route_id if allocs else None)

    # Find operational buses in surrounding corridors with free seats
    candidates = find_compatible_vehicles(
        db,
        exclude_vehicle_id=source_vehicle.id,
        origin_route_id=origin_route_id,
        min_seats=1,
    )
    # Track mutable remaining seats per receiving bus so we NEVER overbook
    remaining_map = {c["vehicle_id"]: c["available_seats"] for c in candidates}
    groups_map = {}
    unassigned = []

    for stu in affected_list:
        # Score each candidate with remaining seats for THIS specific student
        ranked = []
        for c in candidates:
            rem = remaining_map.get(c["vehicle_id"], 0)
            if rem <= 0:
                continue
            score = c["compatibility_score"]
            # Prefer exact same pickup/stop compatibility bonus
            if c.get("route_id") and stu.get("route_id") and c["route_id"] == stu["route_id"]:
                score += 15.0
            ranked.append((score, c))

        ranked.sort(key=lambda x: -x[0])
        if not ranked:
            unassigned.append(stu)
            continue

        best_score, chosen = ranked[0]
        vid = chosen["vehicle_id"]
        remaining_map[vid] -= 1

        if vid not in groups_map:
            groups_map[vid] = {
                "vehicle_id": vid,
                "vehicle_code": chosen["vehicle_code"],
                "registration_number": chosen["registration_number"],
                "route_code": chosen["route_code"],
                "driver_name": chosen["driver_name"],
                "initial_available": chosen["available_seats"],
                "remaining_after_plan": remaining_map[vid],
                "compatibility_score": round(best_score, 1),
                "match_reasons": chosen["match_reasons"],
                "eta_minutes": chosen["eta_minutes"],
                "students": [],
            }
        groups_map[vid]["remaining_after_plan"] = remaining_map[vid]
        groups_map[vid]["students"].append(stu)

    groups = list(groups_map.values())
    assigned_count = sum(len(g["students"]) for g in groups)
    shortage_count = len(unassigned)

    if shortage_count == 0:
        summary = f"Feasible plan: all {assigned_count} affected student(s) redistributed across {len(groups)} compatible bus(es) without exceeding capacity."
    else:
        summary = f"Partial plan: {assigned_count} assigned across {len(groups)} bus(es); SHORTAGE of {shortage_count} seat(s) requires manual supervisor dispatch."

    plan_payload = {
        "groups": groups,
        "unassigned_students": unassigned,
        "source_vehicle_reg": source_vehicle.registration_number,
        "disruption_type": disruption_type,
    }

    cnt = db.query(RedistributionPlan).count() + 1
    plan_code = f"RDP-{utcnow().year}-{cnt:03d}"
    plan = RedistributionPlan(
        plan_code=plan_code,
        incident_id=incident_id,
        source_vehicle_id=source_vehicle.id,
        disruption_type=disruption_type,
        affected_students_count=len(affected_list),
        assigned_students_count=assigned_count,
        shortage_count=shortage_count,
        plan_json=json.dumps(plan_payload),
        summary=summary,
        status="proposed",
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return serialize_plan(plan)


def serialize_plan(plan: RedistributionPlan) -> dict:
    payload = json.loads(plan.plan_json)
    return {
        "id": plan.id,
        "plan_code": plan.plan_code,
        "incident_id": plan.incident_id,
        "source_vehicle_id": plan.source_vehicle_id,
        "source_vehicle_reg": payload.get("source_vehicle_reg"),
        "disruption_type": plan.disruption_type,
        "affected_students_count": plan.affected_students_count,
        "assigned_students_count": plan.assigned_students_count,
        "shortage_count": plan.shortage_count,
        "summary": plan.summary,
        "status": plan.status,
        "approval_note": plan.approval_note,
        "groups": payload.get("groups", []),
        "unassigned_students": payload.get("unassigned_students", []),
        "created_at": plan.created_at.isoformat(),
        "executed_at": plan.executed_at.isoformat() if plan.executed_at else None,
    }


def execute_redistribution_plan(
    db: Session,
    plan: RedistributionPlan,
    actor_user_id: int,
    supervisor_id: int | None,
    approval_note: str,
) -> dict:
    """Atomically executes a supervisor-approved multi-bus redistribution plan.
    Re-verifies live capacity before writing reservations & updating allocations.
    """
    if plan.status == "executed":
        raise ValueError("Redistribution plan has already been executed.")

    payload = json.loads(plan.plan_json)
    source_v = db.query(Vehicle).filter(Vehicle.id == plan.source_vehicle_id).first()
    if source_v:
        source_v.status = "out_of_service" if plan.disruption_type in ("breakdown", "cancellation") else source_v.status

    moved_count = 0
    res_seq = db.query(SeatReservation).count() + 101
    for grp in payload.get("groups", []):
        target_v = db.query(Vehicle).filter(Vehicle.id == grp["vehicle_id"]).first()
        if not target_v:
            continue
        live_occ = compute_vehicle_occupancy(db, target_v)
        seats_needed = len(grp["students"])
        if seats_needed > live_occ["available_seats"]:
            raise ValueError(
                f"Capacity changed: {target_v.registration_number} now has {live_occ['available_seats']} free seat(s), needs {seats_needed}. Regenerate plan."
            )
        if target_v.status == "reserve":
            target_v.status = "active"

        for stu_info in grp["students"]:
            sid = stu_info["student_id"]
            alloc = db.query(StudentAllocation).filter(StudentAllocation.student_id == sid).first()
            stu = db.query(Student).filter(Student.id == sid).first()
            if not stu:
                continue
            if alloc:
                alloc.reassigned_from_vehicle_id = plan.source_vehicle_id
                alloc.vehicle_id = target_v.id
                alloc.reassignment_reason = f"Recovery Plan {plan.plan_code} ({plan.disruption_type}): {approval_note}"

            res_cnt = res_seq
            res_seq += 1
            db.add(SeatReservation(
                reservation_code=f"RES-{utcnow().year}-{res_cnt:04d}",
                student_id=sid,
                original_vehicle_id=plan.source_vehicle_id,
                vehicle_id=target_v.id,
                route_id=alloc.route_id if alloc else None,
                reason=f"Recovery plan {plan.plan_code} ({plan.disruption_type})",
                status="approved",
                compatibility_score=grp.get("compatibility_score", 0.0),
                expires_at=utcnow() + timedelta(hours=3),
                reviewed_by_user_id=actor_user_id,
                review_note=approval_note,
            ))
            db.add(Notification(
                title=f"Bus Transfer Approved — {target_v.registration_number}",
                message=f"Due to {plan.disruption_type.replace('_', ' ')} on {payload.get('source_vehicle_reg')}, your seat has been transferred to {target_v.registration_number}. {approval_note}",
                audience_role="student",
                target_user_id=stu.user_id,
                priority="critical",
                category="recovery",
                created_by_user_id=actor_user_id,
            ))
            moved_count += 1

        db.add(Notification(
            title=f"Recovery Transfers Incoming — {target_v.registration_number}",
            message=f"{len(grp['students'])} student(s) transferred under Recovery Plan {plan.plan_code} from {payload.get('source_vehicle_reg')}.",
            audience_role="driver",
            priority="warning",
            category="recovery",
            created_by_user_id=actor_user_id,
        ))

    if plan.incident_id:
        inc = db.query(Incident).filter(Incident.id == plan.incident_id).first()
        if inc:
            inc.status = "resolved"
            inc.resolution_notes = f"Executed Recovery Plan {plan.plan_code}: moved {moved_count} student(s). {approval_note}"
            inc.resolved_at = utcnow()

    plan.status = "executed"
    plan.approved_by_user_id = actor_user_id
    plan.approval_note = approval_note
    plan.executed_at = utcnow()

    db.add(SupervisorAction(
        supervisor_id=supervisor_id,
        actor_user_id=actor_user_id,
        action_type="execute_recovery_plan",
        target_entity="redistribution_plan",
        target_id=plan.id,
        summary=f"Executed {plan.plan_code}: redistributed {moved_count} student(s) across {len(payload.get('groups', []))} bus(es)",
        reason=approval_note,
    ))
    db.commit()
    db.refresh(plan)
    return serialize_plan(plan)
