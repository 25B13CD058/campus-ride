import secrets
from datetime import date, datetime, timezone
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload

from app.models import (
    Attendance,
    BoardingRecord,
    SeatReservation,
    Stop,
    Student,
    StudentAllocation,
    Trip,
    Vehicle,
)
from app.services.allocation_service import create_alternative_reservation
from app.services.occupancy_service import compute_vehicle_occupancy


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def generate_opaque_qr_token() -> str:
    """Generates an opaque, non-PII QR verification identifier."""
    return f"AUQR-{secrets.token_hex(8).upper()}"


def process_qr_boarding(
    db: Session,
    qr_token: str,
    trip: Trip,
    vehicle: Vehicle,
    actor_user_id: int,
    mode: str = "board",  # board | exit
    stop_id: int | None = None,
    scan_method: str = "qr",
    override_note: str | None = None,
) -> dict:
    """Transaction-safe QR identity verification, duplicate protection, capacity check & smart reallocation."""
    cleaned = qr_token.strip().upper()
    student = (
        db.query(Student)
        .options(
            joinedload(Student.user),
            joinedload(Student.allocation).joinedload(StudentAllocation.route),
            joinedload(Student.allocation).joinedload(StudentAllocation.vehicle),
            joinedload(Student.allocation).joinedload(StudentAllocation.pickup_stop),
            joinedload(Student.allocation).joinedload(StudentAllocation.dropoff_stop),
        )
        .filter(Student.qr_token == cleaned)
        .first()
    )
    if not student:
        raise HTTPException(status_code=404, detail="Invalid or unrecognized university QR token.")

    if student.pass_status in ("suspended", "expired"):
        raise HTTPException(
            status_code=403,
            detail=f"Student ID {student.student_code} pass is {student.pass_status}. Boarding denied.",
        )
    if student.qr_expires_at and student.qr_expires_at < utcnow():
        raise HTTPException(status_code=403, detail=f"QR pass for {student.student_code} has expired.")

    stop_obj = db.query(Stop).filter(Stop.id == stop_id).first() if stop_id else None
    stop_name = stop_obj.name if stop_obj else (
        student.allocation.pickup_stop.name if (mode == "board" and student.allocation and student.allocation.pickup_stop)
        else (student.allocation.dropoff_stop.name if (student.allocation and student.allocation.dropoff_stop) else "Campus Stop")
    )

    # EXIT WORKFLOW
    if mode == "exit":
        active_board = (
            db.query(BoardingRecord)
            .filter(
                BoardingRecord.student_id == student.id,
                BoardingRecord.trip_id == trip.id,
                BoardingRecord.status.in_(["boarded", "pending_verification"]),
            )
            .order_by(BoardingRecord.id.desc())
            .first()
        )
        if not active_board:
            raise HTTPException(
                status_code=409,
                detail=f"No active boarding record found for {student.user.full_name} ({student.student_code}) on this trip.",
            )
        now = utcnow()
        active_board.status = "exited"
        active_board.exit_stop_id = stop_id
        active_board.exit_stop_name = stop_name
        active_board.exited_at = now

        att = (
            db.query(Attendance)
            .filter(Attendance.student_id == student.id, Attendance.trip_id == trip.id)
            .first()
        )
        if att:
            att.exit_time = now
            att.exit_stop = stop_name

        db.commit()
        occ = compute_vehicle_occupancy(db, vehicle, trip)
        return {
            "success": True,
            "action": "exit",
            "student_code": student.student_code,
            "student_name": student.user.full_name,
            "stop_name": stop_name,
            "timestamp": now.isoformat(),
            "occupancy": occ,
            "message": f"{student.user.full_name} exited at {stop_name}. Available seats: {occ['available_seats']}/{occ['total_seats']}.",
        }

    # BOARDING WORKFLOW
    # 1. Duplicate boarding prevention
    dup = (
        db.query(BoardingRecord)
        .filter(
            BoardingRecord.student_id == student.id,
            BoardingRecord.trip_id == trip.id,
            BoardingRecord.status.in_(["boarded", "pending_verification"]),
        )
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate scan rejected: {student.user.full_name} ({student.student_code}) already boarded at {dup.boarded_at.strftime('%H:%M')}.",
        )

    # 2. Check if student holds an active reservation for THIS alternative bus
    reservation = (
        db.query(SeatReservation)
        .filter(
            SeatReservation.student_id == student.id,
            SeatReservation.vehicle_id == vehicle.id,
            SeatReservation.status == "reserved",
        )
        .first()
    )

    # 3. Verify route/bus eligibility (wrong-bus boarding check)
    alloc = student.allocation
    if not reservation and scan_method != "manual_supervisor":
        if not alloc or not alloc.is_active:
            raise HTTPException(
                status_code=403,
                detail=f"Student {student.student_code} has no active bus allocation. Request supervisor approval.",
            )
        if alloc.route_id != trip.route_id and alloc.vehicle_id != vehicle.id:
            raise HTTPException(
                status_code=403,
                detail=f"Wrong bus boarding rejected: {student.student_code} is assigned to {alloc.vehicle.registration_number} ({alloc.route.route_code}), not {vehicle.registration_number}.",
            )

    # 4. Capacity check (prevents boarding beyond vehicle capacity & triggers smart alternative engine!)
    occ = compute_vehicle_occupancy(db, vehicle, trip)
    effective_available = occ["available_seats"] + (1 if reservation else 0)
    if effective_available <= 0:
        alt = create_alternative_reservation(
            db,
            student=student,
            original_vehicle=vehicle,
            reason=f"Capacity full ({occ['occupied_seats']}/{occ['total_seats']}) during QR scan on {vehicle.registration_number}",
            actor_user_id=actor_user_id,
            auto_reserve=True,
        )
        db.commit()
        return {
            "success": False,
            "action": "bus_full_reassigned" if alt["allocated"] else "bus_full_pending",
            "student_code": student.student_code,
            "student_name": student.user.full_name,
            "occupancy": occ,
            "alternative": alt,
            "message": alt["message"],
        }

    # 5. Record verified boarding
    now = utcnow()
    is_offline = scan_method == "offline_sync"
    br = BoardingRecord(
        student_id=student.id,
        trip_id=trip.id,
        vehicle_id=vehicle.id,
        scan_method=scan_method,
        qr_token_used=cleaned,
        boarding_stop_id=stop_id,
        boarding_stop_name=stop_name,
        boarded_at=now,
        status="pending_verification" if is_offline else "boarded",
        is_verified=not is_offline,
        recorded_by_user_id=actor_user_id,
        notes=override_note or ("Fulfilled alternative seat reservation" if reservation else "Verified QR boarding"),
    )
    db.add(br)

    if reservation:
        reservation.status = "fulfilled"

    att = Attendance(
        student_id=student.id,
        trip_id=trip.id,
        route_id=trip.route_id,
        vehicle_id=vehicle.id,
        attendance_date=date.today(),
        direction=trip.direction,
        status="present",
        boarding_time=now,
        boarding_stop=stop_name,
        remarks=br.notes,
        is_demo=False,
    )
    db.add(att)
    db.commit()

    updated_occ = compute_vehicle_occupancy(db, vehicle, trip)
    return {
        "success": True,
        "action": "board",
        "student_code": student.student_code,
        "student_name": student.user.full_name,
        "department": student.department,
        "stop_name": stop_name,
        "timestamp": now.isoformat(),
        "scan_method": scan_method,
        "is_verified": br.is_verified,
        "occupancy": updated_occ,
        "message": f"Verified: {student.user.full_name} boarded {vehicle.registration_number}. Occupancy: {updated_occ['occupied_seats']}/{updated_occ['total_seats']} ({updated_occ['occupancy_pct']}%).",
    }
