import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import (
    BusSupervisor,
    DepartmentSetting,
    Driver,
    Incident,
    RedistributionPlan,
    RoadDisruption,
    Route,
    RouteRecommendation,
    Trip,
    User,
    Vehicle,
)
from app.services.occupancy_service import compute_vehicle_occupancy
from app.services.recovery_service import (
    execute_redistribution_plan,
    generate_redistribution_plan,
    serialize_plan,
)
from app.services.safe_route_service import (
    DEFAULT_SCORING_WEIGHTS,
    generate_route_recommendation,
    get_scoring_weights,
    serialize_recommendation,
)
from app.services.ws_manager import fleet_ws

router = APIRouter(prefix="/api/orchestration", tags=["Orchestration Engines (v3)"])


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class DisruptionCreate(BaseModel):
    route_id: int | None = None
    disruption_type: str = Field("congestion", pattern="^(congestion|road_closure|construction|accident|unsafe_segment|vehicle_restriction)$")
    severity: str = Field("high", pattern="^(low|medium|high|critical)$")
    segment_name: str = Field(..., min_length=3, max_length=160)
    description: str = Field(..., min_length=5, max_length=1000)
    latitude: float = 17.0680
    longitude: float = 82.1480
    radius_m: float = 500.0
    estimated_delay_min: int = Field(16, ge=1, le=180)
    blocks_heavy_buses: bool = False
    safety_verified: bool = False
    data_source: str = "supervisor_report"


class EvaluateRouteRequest(BaseModel):
    vehicle_id: int
    disruption_id: int


class DriverDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(accepted|rejected)$")
    note: str | None = None


class WeightsUpdateRequest(BaseModel):
    weights: dict[str, float]


class GeneratePlanRequest(BaseModel):
    source_vehicle_id: int
    disruption_type: str = Field("breakdown", pattern="^(breakdown|driver_absence|cancellation|overcrowding|missed_pickup)$")
    incident_id: int | None = None


class ExecutePlanRequest(BaseModel):
    approval_note: str = Field("Approved multi-bus redistribution plan.", min_length=3, max_length=255)


def seed_orchestration_if_empty(db: Session):
    """Idempotent seed for RoadDisruption & RouteRecommendation demo scenarios."""
    if db.query(RoadDisruption).count() > 0:
        return
    r1 = db.query(Route).filter(Route.route_code == "AU-R01").first()
    r4 = db.query(Route).filter(Route.route_code == "AU-R04").first()
    v1 = db.query(Vehicle).filter(Vehicle.registration_number == "AP 39 AB 1234").first()

    d1 = RoadDisruption(
        disruption_code="DRP-2026-001",
        route_id=r1.id if r1 else None,
        disruption_type="construction",
        severity="high",
        segment_name="Samalkota – Peddapuram Canal Bridge",
        description="Culvert expansion work narrowing ADB Road to single lane; buses experiencing 16–20 min queue.",
        latitude=17.0680,
        longitude=82.1480,
        radius_m=600.0,
        estimated_delay_min=18,
        blocks_heavy_buses=False,
        safety_verified=False,
        data_source="supervisor_report",
        status="active",
        is_demo=True,
    )
    d2 = RoadDisruption(
        disruption_code="DRP-2026-002",
        route_id=r4.id if r4 else None,
        disruption_type="road_closure",
        severity="critical",
        segment_name="Diwancheruvu Underpass Approach",
        description="Waterlogging and maintenance diversion blocking heavy-bus passage.",
        latitude=17.0398,
        longitude=81.8592,
        radius_m=500.0,
        estimated_delay_min=24,
        blocks_heavy_buses=True,
        safety_verified=True,
        data_source="demo_scenario",
        status="active",
        is_demo=True,
    )
    db.add_all([d1, d2])
    db.flush()

    if v1 and r1:
        t1 = db.query(Trip).filter(Trip.vehicle_id == v1.id).order_by(Trip.id.desc()).first()
        generate_route_recommendation(db, vehicle=v1, disruption=d1, trip=t1)
    db.commit()


@router.get("/summary")
def orchestration_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vehicles = db.query(Vehicle).all()
    occs = [compute_vehicle_occupancy(db, v) for v in vehicles]
    active_disruptions = db.query(RoadDisruption).filter(RoadDisruption.status == "active").count()
    pending_recs = db.query(RouteRecommendation).filter(RouteRecommendation.driver_decision == "pending").count()
    open_plans = db.query(RedistributionPlan).filter(RedistributionPlan.status == "proposed").count()
    executed_plans = db.query(RedistributionPlan).filter(RedistributionPlan.status == "executed").count()
    return {
        "engines": {
            "smart_capacity": {
                "status": "operational",
                "full_buses": sum(1 for o in occs if o["occupancy_status"] == "full"),
                "nearly_full": sum(1 for o in occs if o["occupancy_status"] == "nearly_full"),
                "total_occupied": sum(o["occupied_seats"] for o in occs),
                "total_capacity": sum(o["total_seats"] for o in occs),
            },
            "fleet_intelligence": {
                "status": "operational",
                "active_vehicles": sum(1 for v in vehicles if v.status == "active"),
                "breakdown_vehicles": sum(1 for v in vehicles if v.status in ("breakdown", "out_of_service")),
            },
            "disruption_recovery": {
                "status": "operational",
                "proposed_plans": open_plans,
                "executed_plans": executed_plans,
            },
            "adaptive_safe_route": {
                "status": "operational",
                "active_disruptions": active_disruptions,
                "pending_driver_decisions": pending_recs,
                "data_honesty_note": "Traffic-based estimates unless external verified road-safety feed is attached. OpenStreetMap alone does not provide live traffic.",
            },
        }
    }


# ---------------- DISRUPTIONS ----------------
@router.get("/disruptions")
def list_disruptions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.query(RoadDisruption).options(joinedload(RoadDisruption.route)).order_by(RoadDisruption.created_at.desc()).all()
    return [
        {
            "id": d.id,
            "disruption_code": d.disruption_code,
            "route_id": d.route_id,
            "route_code": d.route.route_code if d.route else "All Corridors",
            "disruption_type": d.disruption_type,
            "severity": d.severity,
            "segment_name": d.segment_name,
            "description": d.description,
            "latitude": d.latitude,
            "longitude": d.longitude,
            "estimated_delay_min": d.estimated_delay_min,
            "blocks_heavy_buses": d.blocks_heavy_buses,
            "safety_verified": d.safety_verified,
            "data_source": d.data_source,
            "status": d.status,
            "created_at": d.created_at.isoformat(),
        }
        for d in items
    ]


@router.post("/disruptions", status_code=201)
async def create_disruption(
    payload: DisruptionCreate,
    current_user: User = Depends(require_roles("supervisor", "driver")),
    db: Session = Depends(get_db),
):
    cnt = db.query(RoadDisruption).count() + 1
    code = f"DRP-{utcnow().year}-{cnt:03d}"
    d = RoadDisruption(
        disruption_code=code,
        reported_by_user_id=current_user.id,
        **payload.model_dump(),
    )
    db.add(d)
    db.commit()
    db.refresh(d)
    await fleet_ws.broadcast("alert_created", {"type": "road_disruption", "code": code, "segment": d.segment_name})
    return {"id": d.id, "disruption_code": code, "status": "active"}


@router.patch("/disruptions/{disruption_id}/clear")
def clear_disruption(
    disruption_id: int,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    d = db.query(RoadDisruption).filter(RoadDisruption.id == disruption_id).first()
    if not d:
        raise HTTPException(status_code=404, detail="Disruption not found.")
    d.status = "cleared"
    d.cleared_at = utcnow()
    db.commit()
    return {"id": d.id, "status": "cleared"}


# ---------------- SAFE-ROUTE INTELLIGENCE ----------------
@router.get("/safe-routes/weights")
def get_weights(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"weights": get_scoring_weights(db), "defaults": DEFAULT_SCORING_WEIGHTS}


@router.put("/safe-routes/weights")
def update_weights(
    payload: WeightsUpdateRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    clean = {k: max(0.0, float(v)) for k, v in payload.weights.items() if k in DEFAULT_SCORING_WEIGHTS}
    if sum(clean.values()) <= 0:
        raise HTTPException(status_code=400, detail="At least one weight must be greater than zero.")
    rec = db.query(DepartmentSetting).filter(DepartmentSetting.key == "safe_route_weights").first()
    if rec:
        rec.value = json.dumps(clean)
    else:
        db.add(DepartmentSetting(key="safe_route_weights", value=json.dumps(clean), description="Adaptive Safe-Route weighted scoring factors"))
    db.commit()
    return {"weights": get_scoring_weights(db)}


@router.get("/safe-routes/recommendations")
def list_recommendations(
    current_user: User = Depends(require_roles("supervisor", "driver", "management")),
    db: Session = Depends(get_db),
):
    q = db.query(RouteRecommendation).options(
        joinedload(RouteRecommendation.vehicle),
        joinedload(RouteRecommendation.route),
    )
    if current_user.role == "driver" and current_user.driver_profile and current_user.driver_profile.assigned_vehicle:
        q = q.filter(RouteRecommendation.vehicle_id == current_user.driver_profile.assigned_vehicle.id)
    items = q.order_by(RouteRecommendation.created_at.desc()).all()
    return [serialize_recommendation(r) for r in items]


@router.post("/safe-routes/evaluate", status_code=201)
async def evaluate_safe_route(
    payload: EvaluateRouteRequest,
    current_user: User = Depends(require_roles("supervisor", "driver")),
    db: Session = Depends(get_db),
):
    v = db.query(Vehicle).options(joinedload(Vehicle.driver)).filter(Vehicle.id == payload.vehicle_id).first()
    d = db.query(RoadDisruption).filter(RoadDisruption.id == payload.disruption_id).first()
    if not v or not d:
        raise HTTPException(status_code=404, detail="Vehicle or road disruption not found.")
    trip = db.query(Trip).filter(Trip.vehicle_id == v.id).order_by(Trip.id.desc()).first()
    res = generate_route_recommendation(db, vehicle=v, disruption=d, trip=trip)
    await fleet_ws.broadcast("route_recommendation", {"code": res.get("recommendation_code"), "vehicle": v.registration_number})
    return res


@router.post("/safe-routes/recommendations/{rec_id}/decision")
async def driver_decide_route(
    rec_id: int,
    payload: DriverDecisionRequest,
    current_user: User = Depends(require_roles("driver", "supervisor")),
    db: Session = Depends(get_db),
):
    rec = db.query(RouteRecommendation).options(joinedload(RouteRecommendation.vehicle)).filter(RouteRecommendation.id == rec_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Route recommendation not found.")
    rec.driver_decision = payload.decision
    rec.driver_note = payload.note or f"Driver {payload.decision} alternative route suggestion."
    rec.decided_at = utcnow()
    db.commit()
    db.refresh(rec)
    await fleet_ws.broadcast("route_recommendation", {"code": rec.recommendation_code, "decision": rec.driver_decision})
    return serialize_recommendation(rec)


# ---------------- DISRUPTION RECOVERY (MULTI-BUS REDISTRIBUTION) ----------------
@router.get("/recovery/plans")
def list_recovery_plans(
    current_user: User = Depends(require_roles("supervisor", "management")),
    db: Session = Depends(get_db),
):
    plans = db.query(RedistributionPlan).order_by(RedistributionPlan.created_at.desc()).all()
    return [serialize_plan(p) for p in plans]


@router.post("/recovery/plans", status_code=201)
def create_recovery_plan(
    payload: GeneratePlanRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    v = db.query(Vehicle).filter(Vehicle.id == payload.source_vehicle_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Source vehicle not found.")
    return generate_redistribution_plan(
        db,
        source_vehicle=v,
        disruption_type=payload.disruption_type,
        incident_id=payload.incident_id,
    )


@router.post("/recovery/plans/{plan_id}/execute")
async def approve_and_execute_plan(
    plan_id: int,
    payload: ExecutePlanRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    plan = db.query(RedistributionPlan).filter(RedistributionPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Redistribution plan not found.")
    sup = db.query(BusSupervisor).filter(BusSupervisor.user_id == current_user.id).first()
    try:
        res = execute_redistribution_plan(db, plan, current_user.id, sup.id if sup else None, payload.approval_note)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    await fleet_ws.broadcast("allocation_update", {"plan_code": res["plan_code"], "status": "executed"})
    return res


@router.post("/recovery/plans/{plan_id}/reject")
def reject_plan(
    plan_id: int,
    payload: ExecutePlanRequest,
    current_user: User = Depends(require_roles("supervisor")),
    db: Session = Depends(get_db),
):
    plan = db.query(RedistributionPlan).filter(RedistributionPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Redistribution plan not found.")
    plan.status = "rejected"
    plan.approval_note = payload.approval_note
    db.commit()
    return serialize_plan(plan)
