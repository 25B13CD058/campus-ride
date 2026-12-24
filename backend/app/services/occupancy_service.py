from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models import BoardingRecord, SeatReservation, Trip, Vehicle


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def expire_stale_reservations(db: Session) -> int:
    """Marks expired seat reservations so reserved seats return to pool."""
    now = utcnow()
    stale = (
        db.query(SeatReservation)
        .filter(SeatReservation.status == "reserved", SeatReservation.expires_at < now)
        .all()
    )
    for r in stale:
        r.status = "expired"
    if stale:
        db.flush()
    return len(stale)


def compute_vehicle_occupancy(db: Session, vehicle: Vehicle, active_trip: Trip | None = None) -> dict:
    """Authoritative seat occupancy snapshot combining baseline + active BoardingRecords + live Reservations."""
    expire_stale_reservations(db)

    if active_trip is None:
        active_trip = (
            db.query(Trip)
            .filter(
                Trip.vehicle_id == vehicle.id,
                Trip.status.in_(["in_progress", "delayed", "stopped_unexpected", "deviated", "breakdown"]),
            )
            .order_by(Trip.id.desc())
            .first()
        )

    boarded_live = 0
    if active_trip:
        boarded_live = (
            db.query(BoardingRecord)
            .filter(
                BoardingRecord.trip_id == active_trip.id,
                BoardingRecord.status.in_(["boarded", "pending_verification"]),
            )
            .count()
        )

    occupied = min(vehicle.total_seats, max(0, (vehicle.baseline_occupied or 0) + boarded_live))
    reserved = (
        db.query(SeatReservation)
        .filter(SeatReservation.vehicle_id == vehicle.id, SeatReservation.status == "reserved")
        .count()
    )
    pending_requests = (
        db.query(SeatReservation)
        .filter(
            SeatReservation.original_vehicle_id == vehicle.id,
            SeatReservation.status == "pending_supervisor",
        )
        .count()
    )

    total = vehicle.total_seats
    effective_used = occupied + reserved
    available = max(0, total - effective_used)
    occupancy_pct = round((occupied / total) * 100, 1) if total > 0 else 0.0
    effective_pct = round((effective_used / total) * 100, 1) if total > 0 else 0.0

    threshold = vehicle.nearly_full_threshold_pct or 80.0
    if vehicle.status in ("out_of_service", "maintenance", "breakdown"):
        occ_status = "out_of_service"
    elif available <= 0:
        occ_status = "full"
    elif effective_pct >= threshold:
        occ_status = "nearly_full"
    else:
        occ_status = "available"

    return {
        "vehicle_id": vehicle.id,
        "vehicle_code": vehicle.vehicle_code,
        "registration_number": vehicle.registration_number,
        "total_seats": total,
        "occupied_seats": occupied,
        "boarded_via_scan": boarded_live,
        "reserved_seats": reserved,
        "available_seats": available,
        "pending_boarding_requests": pending_requests,
        "occupancy_pct": occupancy_pct,
        "effective_pct": effective_pct,
        "threshold_pct": threshold,
        "occupancy_status": occ_status,
        "vehicle_status": vehicle.status,
    }


def reconcile_trip_occupancy(db: Session, trip: Trip) -> dict:
    """Reconciles un-exited boarding records at the end of a trip."""
    open_records = (
        db.query(BoardingRecord)
        .filter(BoardingRecord.trip_id == trip.id, BoardingRecord.status == "boarded")
        .all()
    )
    now = utcnow()
    for rec in open_records:
        rec.status = "exited"
        rec.exited_at = now
        rec.notes = (rec.notes or "") + " [Auto-reconciled at trip end]"
    trip.reconciled = True
    trip.reconciliation_note = f"Reconciled {len(open_records)} un-exited record(s) at trip completion."
    db.flush()
    return {"reconciled_records": len(open_records), "note": trip.reconciliation_note}
