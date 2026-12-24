from collections import defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.auth import require_roles
from app.database import get_db
from app.models import (
    Attendance,
    FinancialEntry,
    Incident,
    Route,
    SeatReservation,
    Student,
    Trip,
    Vehicle,
    VehicleMaintenance,
)
from app.services.occupancy_service import compute_vehicle_occupancy

router = APIRouter(prefix="/api/management", tags=["College Management (Read-Only)"])


@router.get("/overview")
def management_overview(
    current_user=Depends(require_roles("management")),
    db: Session = Depends(get_db),
):
    vehicles = db.query(Vehicle).all()
    occs = [compute_vehicle_occupancy(db, v) for v in vehicles]
    total_cap = sum(o["total_seats"] for o in occs if o["vehicle_status"] in ("active", "reserve"))
    total_occ = sum(o["occupied_seats"] for o in occs if o["vehicle_status"] in ("active", "reserve"))
    avg_occ = round((total_occ / total_cap) * 100, 1) if total_cap else 0.0

    trips = db.query(Trip).all()
    on_time = sum(1 for t in trips if t.delay_minutes <= 5)
    punctuality = round((on_time / len(trips)) * 100, 1) if trips else 100.0

    att = db.query(Attendance).all()
    present_like = sum(1 for a in att if a.status in ("present", "late"))
    att_rate = round((present_like / len(att)) * 100, 1) if att else 0.0

    incidents = db.query(Incident).all()
    reservations = db.query(SeatReservation).count()
    maint = db.query(VehicleMaintenance).all()
    fin = db.query(FinancialEntry).all()

    months = sorted({f.month for f in fin})
    monthly_fin = [
        {
            "month": m,
            "revenue": sum(f.amount for f in fin if f.month == m and f.entry_type == "revenue"),
            "expense": sum(f.amount for f in fin if f.month == m and f.entry_type == "expense"),
        }
        for m in months
    ]

    return {
        "kpis": {
            "total_fleet": len(vehicles),
            "active_fleet": sum(1 for v in vehicles if v.status == "active"),
            "avg_seat_occupancy_pct": avg_occ,
            "punctuality_pct": punctuality,
            "monthly_attendance_pct": att_rate,
            "breakdown_count": sum(1 for i in incidents if i.category == "breakdown"),
            "reassignment_count": reservations,
            "maintenance_expenditure": sum(m.cost for m in maint),
            "total_incidents": len(incidents),
        },
        "monthly_financials": monthly_fin,
        "fleet_status": [
            {"status": "Active", "count": sum(1 for v in vehicles if v.status == "active")},
            {"status": "Reserve", "count": sum(1 for v in vehicles if v.status == "reserve")},
            {"status": "Breakdown", "count": sum(1 for v in vehicles if v.status == "breakdown")},
            {"status": "Maintenance", "count": sum(1 for v in vehicles if v.status == "maintenance")},
        ],
    }


@router.get("/fleet-performance")
def fleet_performance(current_user=Depends(require_roles("management")), db: Session = Depends(get_db)):
    vehicles = db.query(Vehicle).options(joinedload(Vehicle.routes)).order_by(Vehicle.vehicle_code.asc()).all()
    return {
        "items": [
            {
                **compute_vehicle_occupancy(db, v),
                "model": v.model,
                "fuel_type": v.fuel_type,
                "route_code": v.routes[0].route_code if v.routes else "Standby",
                "odometer_km": v.odometer_km,
                "monthly_operating_cost": v.monthly_operating_cost,
            }
            for v in vehicles
        ]
    }


@router.get("/route-analytics")
def route_analytics(current_user=Depends(require_roles("management")), db: Session = Depends(get_db)):
    routes = db.query(Route).options(joinedload(Route.assigned_vehicle), joinedload(Route.allocations), joinedload(Route.route_stops)).all()
    trips = db.query(Trip).all()
    items = []
    for r in routes:
        rt = [t for t in trips if t.route_id == r.id]
        avg_delay = round(sum(t.delay_minutes for t in rt) / len(rt), 1) if rt else 0.0
        occ = compute_vehicle_occupancy(db, r.assigned_vehicle) if r.assigned_vehicle else None
        items.append({
            "route_code": r.route_code,
            "name": r.name,
            "zone": r.corridor_zone,
            "vehicle_reg": r.assigned_vehicle.registration_number if r.assigned_vehicle else "Unassigned",
            "stops": len(r.route_stops),
            "allocated_students": len(r.allocations),
            "occupied_seats": occ["occupied_seats"] if occ else 0,
            "total_seats": occ["total_seats"] if occ else 0,
            "occupancy_pct": occ["occupancy_pct"] if occ else 0,
            "avg_delay_min": avg_delay,
        })
    return {"items": items}


@router.get("/attendance-analytics")
def attendance_analytics(current_user=Depends(require_roles("management")), db: Session = Depends(get_db)):
    att = db.query(Attendance).all()
    by_date = defaultdict(lambda: {"present": 0, "late": 0, "absent": 0})
    for a in att:
        ds = a.attendance_date.isoformat()
        if a.status in by_date[ds]:
            by_date[ds][a.status] += 1
    return {
        "total": len(att),
        "present": sum(1 for a in att if a.status == "present"),
        "late": sum(1 for a in att if a.status == "late"),
        "absent": sum(1 for a in att if a.status == "absent"),
        "trend": [{"date": d, **v} for d, v in sorted(by_date.items())[-14:]],
    }


@router.get("/incident-reports")
def incident_reports(current_user=Depends(require_roles("management")), db: Session = Depends(get_db)):
    incs = db.query(Incident).options(joinedload(Incident.vehicle)).order_by(Incident.created_at.desc()).all()
    by_cat = defaultdict(int)
    for i in incs:
        by_cat[i.category] += 1
    return {
        "by_category": [{"category": k.replace("_", " ").title(), "count": v} for k, v in sorted(by_cat.items())],
        "items": [
            {
                "incident_code": i.incident_code,
                "category": i.category,
                "severity": i.severity,
                "title": i.title,
                "vehicle_reg": i.vehicle.registration_number if i.vehicle else "—",
                "status": i.status,
                "created_at": i.created_at.isoformat(),
            }
            for i in incs
        ],
    }


@router.get("/maintenance-reports")
def maintenance_reports(current_user=Depends(require_roles("management")), db: Session = Depends(get_db)):
    items = db.query(VehicleMaintenance).options(joinedload(VehicleMaintenance.vehicle)).order_by(VehicleMaintenance.service_date.desc()).all()
    return {
        "total_expenditure": sum(m.cost for m in items),
        "items": [
            {
                "id": m.id,
                "vehicle_reg": m.vehicle.registration_number if m.vehicle else "—",
                "maintenance_type": m.maintenance_type,
                "service_date": m.service_date.isoformat(),
                "next_due_date": m.next_due_date.isoformat() if m.next_due_date else None,
                "cost": m.cost,
                "vendor": m.vendor,
                "status": m.status,
                "notes": m.notes,
            }
            for m in items
        ],
    }


@router.get("/statistics")
def transport_statistics(current_user=Depends(require_roles("management")), db: Session = Depends(get_db)):
    students = db.query(Student).all()
    by_dept = defaultdict(int)
    for s in students:
        by_dept[s.department] += 1
    fin = db.query(FinancialEntry).all()
    return {
        "total_students": len(students),
        "fee_paid": sum(1 for s in students if s.fee_paid),
        "fee_pending": sum(1 for s in students if not s.fee_paid),
        "by_department": [{"department": k, "students": v} for k, v in sorted(by_dept.items(), key=lambda x: -x[1])],
        "total_revenue_6m": sum(f.amount for f in fin if f.entry_type == "revenue"),
        "total_expense_6m": sum(f.amount for f in fin if f.entry_type == "expense"),
    }
