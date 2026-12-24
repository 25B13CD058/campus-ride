import os
import tempfile
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient

tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{tmp_db.name}"

from app.main import app  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models import Incident, Notification, Student, Trip, Vehicle  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _login(client, email, password):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"], r.json()["user"]


def test_rbac_and_all_four_portals(client):
    sup_tok, _ = _login(client, "supervisor@adityauniversity.edu", "Supervisor@123")
    stu_tok, stu_user = _login(client, "student@adityauniversity.edu", "Student@123")
    drv_tok, _ = _login(client, "driver@adityauniversity.edu", "Driver@123")
    mgmt_tok, _ = _login(client, "management@adityauniversity.edu", "Manage@123")

    # QR token is opaque (no email/name/password)
    assert stu_user["qr_token"].startswith("AUQR-")
    assert "sravani" not in stu_user["qr_token"].lower()

    # Unauthorized blocked
    assert client.get("/api/supervisor/command-dashboard").status_code == 401
    # Cross-role forbidden
    assert client.get("/api/supervisor/command-dashboard", headers={"Authorization": f"Bearer {stu_tok}"}).status_code == 403
    assert client.get("/api/supervisor/command-dashboard", headers={"Authorization": f"Bearer {drv_tok}"}).status_code == 403
    assert client.get("/api/supervisor/command-dashboard", headers={"Authorization": f"Bearer {mgmt_tok}"}).status_code == 403
    assert client.get("/api/management/overview", headers={"Authorization": f"Bearer {sup_tok}"}).status_code == 403

    # Authorized succeed
    assert client.get("/api/supervisor/command-dashboard", headers={"Authorization": f"Bearer {sup_tok}"}).status_code == 200
    assert client.get("/api/student/dashboard", headers={"Authorization": f"Bearer {stu_tok}"}).status_code == 200
    assert client.get("/api/driver/dashboard", headers={"Authorization": f"Bearer {drv_tok}"}).status_code == 200
    assert client.get("/api/management/overview", headers={"Authorization": f"Bearer {mgmt_tok}"}).status_code == 200


def test_scenario_1_qr_board_duplicate_and_exit(client):
    drv_tok, _ = _login(client, "driver@adityauniversity.edu", "Driver@123")
    h = {"Authorization": f"Bearer {drv_tok}"}

    dash_before = client.get("/api/driver/dashboard", headers=h).json()
    assert dash_before["vehicle"]["registration_number"] == "AP 39 AB 1234"
    assert dash_before["occupancy"]["occupied_seats"] == 41
    assert dash_before["occupancy"]["total_seats"] == 50

    # Valid QR boarding: 41 -> 42
    board = client.post("/api/driver/scan", headers=h, json={"qr_token": "AUQR-7F2A91C4B801D3E5", "mode": "board"})
    assert board.status_code == 200, board.text
    assert board.json()["success"] is True
    assert board.json()["occupancy"]["occupied_seats"] == 42
    assert board.json()["occupancy"]["available_seats"] == 8

    # Duplicate scan rejected (409)
    dup = client.post("/api/driver/scan", headers=h, json={"qr_token": "AUQR-7F2A91C4B801D3E5", "mode": "board"})
    assert dup.status_code == 409

    # Wrong bus boarding rejected (Karthik is assigned to AU-R02 / AP 39 CD 5678, not AU-R01)
    wrong = client.post("/api/driver/scan", headers=h, json={"qr_token": "AUQR-8C4B22D9E107A4F2", "mode": "board"})
    assert wrong.status_code == 403

    # Exit scan: 42 -> 41
    ex = client.post("/api/driver/scan", headers=h, json={"qr_token": "AUQR-7F2A91C4B801D3E5", "mode": "exit"})
    assert ex.status_code == 200, ex.text
    assert ex.json()["occupancy"]["occupied_seats"] == 41


def test_scenario_2_full_bus_smart_alternative_allocation(client):
    # Driver of FULL bus AP 39 CD 5678 (50/50)
    drv2_tok, _ = _login(client, "ramesh.g@adityauniversity.edu", "Driver@123")
    h = {"Authorization": f"Bearer {drv2_tok}"}

    res = client.post("/api/driver/scan", headers=h, json={"qr_token": "AUQR-8C4B22D9E107A4F2", "mode": "board"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["success"] is False
    assert body["action"] == "bus_full_reassigned"
    assert body["alternative"]["allocated"] is True
    assert body["alternative"]["recommended_vehicle"]["available_seats"] > 0


def test_scenarios_3_5_gps_unexpected_stop_and_route_deviation(client):
    drv_tok, _ = _login(client, "driver@adityauniversity.edu", "Driver@123")
    h = {"Authorization": f"Bearer {drv_tok}"}
    dash = client.get("/api/driver/dashboard", headers=h).json()
    trip_id = dash["active_trip"]["id"]

    # Send GPS coordinate far off AU-R01 corridor -> triggers route_deviation alert
    dev = client.post("/api/driver/gps/ping", headers=h, json={
        "trip_id": trip_id,
        "latitude": 17.0200,
        "longitude": 82.0500,
        "speed_kmh": 35.0,
    })
    assert dev.status_code == 200
    assert any(a["type"] == "route_deviation" for a in dev.json()["alerts"])

    # Verify supervisor sees unexpected stop & route deviation incidents
    sup_tok, _ = _login(client, "supervisor@adityauniversity.edu", "Supervisor@123")
    sh = {"Authorization": f"Bearer {sup_tok}"}
    incs = client.get("/api/supervisor/incidents", headers=sh).json()
    cats = {i["category"] for i in incs}
    assert "unexpected_stop" in cats
    assert "route_deviation" in cats
    assert "breakdown" in cats
    assert "gps_offline" in cats


def test_scenario_4_breakdown_replacement_and_student_notification(client):
    sup_tok, _ = _login(client, "supervisor@adityauniversity.edu", "Supervisor@123")
    sh = {"Authorization": f"Bearer {sup_tok}"}
    incs = client.get("/api/supervisor/incidents?category=breakdown", headers=sh).json()
    assert len(incs) >= 1
    b_inc = incs[0]

    reps = client.get(f"/api/supervisor/breakdowns/{b_inc['id']}/replacements", headers=sh).json()
    assert len(reps["candidates"]) > 0
    reserve = next((c for c in reps["candidates"] if c["registration_number"] == "AP 39 MN 6789"), reps["candidates"][0])

    replaced = client.post(f"/api/supervisor/breakdowns/{b_inc['id']}/replace", headers=sh, json={
        "replacement_vehicle_id": reserve["vehicle_id"],
        "reason": "Dispatched reserve standby bus for Rajahmundry corridor.",
        "notify_students": True,
    })
    assert replaced.status_code == 200, replaced.text
    assert replaced.json()["status"] == "resolved"
    assert replaced.json()["reassigned_count"] >= 1


def test_scenario_6_stale_gps_and_management_reports(client):
    sup_tok, _ = _login(client, "supervisor@adityauniversity.edu", "Supervisor@123")
    fm = client.get("/api/supervisor/fleet-map?filter_by=gps_offline", headers={"Authorization": f"Bearer {sup_tok}"}).json()
    regs = {i["registration_number"] for i in fm["items"]}
    assert "AP 39 KL 2345" in regs
    stale_bus = next(i for i in fm["items"] if i["registration_number"] == "AP 39 KL 2345")
    assert stale_bus["gps_freshness"]["gps_state"] == "stale"
    assert stale_bus["gps_freshness"]["is_live"] is False

    mgmt_tok, _ = _login(client, "management@adityauniversity.edu", "Manage@123")
    mh = {"Authorization": f"Bearer {mgmt_tok}"}
    for ep in [
        "/api/management/overview",
        "/api/management/fleet-performance",
        "/api/management/route-analytics",
        "/api/management/attendance-analytics",
        "/api/management/incident-reports",
        "/api/management/maintenance-reports",
        "/api/management/statistics",
    ]:
        assert client.get(ep, headers=mh).status_code == 200


def test_orchestration_adaptive_safe_route_and_safety_gate(client):
    sup_tok, _ = _login(client, "supervisor@adityauniversity.edu", "Supervisor@123")
    drv_tok, _ = _login(client, "driver@adityauniversity.edu", "Driver@123")
    sh = {"Authorization": f"Bearer {sup_tok}"}
    dh = {"Authorization": f"Bearer {drv_tok}"}

    # Orchestration 4-engine summary works
    summ = client.get("/api/orchestration/summary", headers=sh).json()
    assert summ["engines"]["adaptive_safe_route"]["active_disruptions"] >= 1

    # Verify seeded safe-route recommendation has hard-excluded shorter unsafe shortcut
    recs = client.get("/api/orchestration/safe-routes/recommendations", headers=dh).json()
    assert len(recs) >= 1
    rec = recs[0]
    assert rec["data_label"] in ("traffic_based", "safety_verified")
    # Ensure the faster canal shortcut WAS excluded by the safety/restriction gate!
    excluded_candidates = [c for c in rec["candidates"] if c["excluded"]]
    assert len(excluded_candidates) >= 1
    assert any("restriction" in " ".join(c["exclusion_reasons"]).lower() or "unsafe" in " ".join(c["exclusion_reasons"]).lower() for c in excluded_candidates)
    # Recommended winner must NOT be excluded
    assert rec["recommended_name"] != excluded_candidates[0]["name"]

    # Configurable weights update
    w_upd = client.put("/api/orchestration/safe-routes/weights", headers=sh, json={
        "weights": {"travel_time": 0.2, "traffic_congestion": 0.2, "road_restrictions": 0.15, "road_safety": 0.25, "route_distance": 0.05, "vehicle_suitability": 0.1, "corridor_deviation": 0.05}
    })
    assert w_upd.status_code == 200
    assert w_upd.json()["weights"]["road_safety"] == 0.25

    # Driver keeps control: accept recommendation explicitly
    dec = client.post(f"/api/orchestration/safe-routes/recommendations/{rec['id']}/decision", headers=dh, json={
        "decision": "accepted",
        "note": "Clear east bypass confirmed by driver.",
    })
    assert dec.status_code == 200
    assert dec.json()["driver_decision"] == "accepted"


def test_orchestration_multi_bus_redistribution_plan(client):
    sup_tok, _ = _login(client, "supervisor@adityauniversity.edu", "Supervisor@123")
    sh = {"Authorization": f"Bearer {sup_tok}"}

    # Find AU-BUS-01 (has multiple students allocated)
    vehicles = client.get("/api/supervisor/vehicles", headers=sh).json()
    src = next(v for v in vehicles if v["registration_number"] == "AP 39 AB 1234")

    # Generate multi-bus redistribution plan for driver absence / breakdown
    plan_res = client.post("/api/orchestration/recovery/plans", headers=sh, json={
        "source_vehicle_id": src["id"],
        "disruption_type": "driver_absence",
    })
    assert plan_res.status_code == 201, plan_res.text
    plan = plan_res.json()
    assert plan["status"] == "proposed"
    assert plan["affected_students_count"] >= 1
    assert plan["assigned_students_count"] + plan["shortage_count"] == plan["affected_students_count"]
    # Verify NO group exceeds receiving bus capacity!
    for grp in plan["groups"]:
        assert grp["remaining_after_plan"] >= 0

    # Approve and execute plan atomically
    exec_res = client.post(f"/api/orchestration/recovery/plans/{plan['id']}/execute", headers=sh, json={
        "approval_note": "Approved automated redistribution test.",
    })
    assert exec_res.status_code == 200, exec_res.text
    assert exec_res.json()["status"] == "executed"

