# CampusRide — Aditya University
## Intelligent Campus Mobility & Fleet Management System (v2.0)

> **Moving your campus, intelligently.**

Official-style institutional transportation platform built for **Aditya University**, combining opaque QR-based student identity verification, transactional real-time seat occupancy, smart alternative bus allocation, live fleet monitoring, unexpected stop detection, route deviation alerts, breakdown replacement workflows, and centralised **Bus Supervisor** operations.

> **Official Logo Asset:** Displays the official **Aditya University** logo sourced directly from `https://maya.adityauniversity.in/assets/images/logo/logo-dark.png` and bundled locally at `frontend/public/aditya-logo-dark.png` (rendered cleanly alongside CampusRide's separate product mark on login, navigation, and student QR passes).

## Role-Based Portals (NO Transport Admin Role)

1. **Student Portal** (`/student`): Dashboard (with scannable opaque QR pass), My Bus, My Route, Seat Allocation (smart alternative bus compatibility & reservations), Attendance & QR Audit, Notifications, Report a Problem (Confidential Safety + Lost Property), Emergency Help (SOS), Profile.
2. **Driver Portal** (`/driver`): Dashboard (prominent live seat occupancy bar + real browser Geolocation GPS sharing), My Bus, My Route, QR Scanner (device camera + manual fallback + offline queue), Passenger Occupancy, Trip Management (with end-of-trip reconciliation), Student List, Report Breakdown, Report Delay, Emergency, Profile.
3. **Bus Supervisor — Central Control Portal** (`/supervisor`): Command Dashboard (10 live KPIs + WebSocket updates), Live Fleet Map (interactive Leaflet map with status/freshness filters), All Buses, Seat Occupancy, Active Trips, Route Monitoring, Bus Allocation (approve/reject/override smart reservations), Student Boarding (manual fallback), Unexpected Stops, Route Deviations, Breakdown Management (replacement dispatch workflow), Emergency Alerts, Driver Comms, Notifications, Reports & Audit Log.
4. **College Management Portal** (`/management`, **Read-Only Oversight**): Overview, Fleet Performance, Route Analytics, Occupancy Reports, Attendance Analytics, Incident Reports, Maintenance Reports, Transport Statistics.

## Local Testing Credentials Only (`DEMO_MODE=true`)

> **Warning — Local Development & Testing Only:** The accounts below are **never** seeded in production (`DEMO_MODE` defaults to `false` when `ENVIRONMENT=production`). Do **not** use these passwords in any live or public deployment.

| Portal | Email | Password (Local Testing Only) |
| :--- | :--- | :--- |
| **Bus Supervisor** | `supervisor@adityauniversity.edu` | `Supervisor@123` |
| **Student** | `student@adityauniversity.edu` | `Student@123` |
| **Driver (AP 39 AB 1234 — 41/50)** | `driver@adityauniversity.edu` | `Driver@123` |
| **Driver (AP 39 CD 5678 — FULL 50/50)** | `ramesh.g@adityauniversity.edu` | `Driver@123` |
| **College Management** | `management@adityauniversity.edu` | `Manage@123` |

## 6 Reproducible Demonstration Scenarios

1. **QR Boarding (`41/50 → 42/50`):** Sign in as `driver@adityauniversity.edu`, open **QR Scanner**, click **Sravani Chitturi** (`AUQR-7F2A91C4B801D3E5`). Occupancy updates immediately. Scanning again rejects as duplicate (`409`); scanning `exit` returns occupancy to `41/50`.
2. **Full Bus Smart Reallocation (`50/50`):** Sign in as `ramesh.g@adityauniversity.edu` (`AP 39 CD 5678`), open **QR Scanner**, click **Karthik Velpuri** (`AUQR-8C4B22D9E107A4F2`). System blocks overcrowding and reserves a seat on a compatible bus with score & notification.
3. **Unexpected Stop Alert:** `AP 39 EF 9012` is stationary 11 min outside approved stop geofence → visible under Supervisor **Unexpected Stops**.
4. **Breakdown Replacement:** `AP 39 GH 3456` has an active engine coolant leak breakdown → open Supervisor **Breakdown Mgmt**, click **Assign Replacement**, approve `AP 39 MN 6789` (reserve standby) → reassigns students & sends notifications.
5. **Route Deviation:** `AP 39 IJ 7890` is `1,420m` off the NH-16 corridor tolerance (`350m`) → visible under Supervisor **Route Deviations**.
6. **Stale / Offline GPS:** `AP 39 KL 2345` has stale telemetry (14 min old) → honestly shows last known position + stale timestamp badge instead of pretending it is live.

## Running Locally

```bash
# Build frontend
cd frontend && npm install && npm run build

# Start unified FastAPI + WebSocket + SPA server
cd ../backend && python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Open: `http://127.0.0.1:8001`  
API docs: `http://127.0.0.1:8001/docs`

## Automated Acceptance Tests

```bash
cd backend && python3 -m pytest -v
```
