"""Aditya University — CampusRide Demonstration Dataset.
Clearly labelled demo data implementing all 6 reproducible scenarios:
  1. Scenario 1: AP 39 AB 1234 at 41/50 -> QR scan moves it to 42/50.
  2. Scenario 2: AP 39 CD 5678 at 50/50 (FULL) -> boarding triggers smart alternative bus recommendation.
  3. Scenario 3: AP 39 EF 9012 unexpectedly stopped outside stop geofence -> alert raised for supervisor.
  4. Scenario 4: AP 39 GH 3456 breakdown -> ready for supervisor replacement allocation.
  5. Scenario 5: AP 39 IJ 7890 route deviation -> deviation distance calculated & alert active.
  6. Scenario 6: AP 39 KL 2345 GPS offline/stale -> shows last known position + stale timestamp honestly.
"""
from datetime import date, datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import (
    Attendance,
    BusSupervisor,
    DepartmentSetting,
    Driver,
    EmergencyAlert,
    FinancialEntry,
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
    TripLocation,
    User,
    Vehicle,
    VehicleMaintenance,
)


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def seed_database(db: Session) -> None:
    if db.query(User).count() > 0:
        return

    today = date.today()
    now = utcnow()

    # 1. Core institutional accounts
    sup_user = User(
        email="supervisor@adityauniversity.edu",
        password_hash=hash_password("Supervisor@123"),
        full_name="Venkateswara Rao K.",
        role="supervisor",
        phone="+91 98480 31100",
        is_demo=True,
    )
    mgmt_user = User(
        email="management@adityauniversity.edu",
        password_hash=hash_password("Manage@123"),
        full_name="Dr. Padmavathi Reddy",
        role="management",
        phone="+91 98480 30001",
        is_demo=True,
    )
    db.add_all([sup_user, mgmt_user])
    db.flush()

    supervisor = BusSupervisor(
        user_id=sup_user.id,
        employee_code="SUP-AU-01",
        zone="All Aditya University Corridors",
        desk_extension="Ext. 1100",
        shift="06:00 – 21:00 IST",
        is_demo=True,
    )
    db.add(supervisor)
    db.flush()

    # 2. Drivers (7 drivers matching 7 vehicles)
    driver_specs = [
        ("driver@adityauniversity.edu", "Srinivasulu Naidu", "+91 98491 11001", "DRV-AU-101", "AP05-2016-004112", today + timedelta(days=520), 12, "on_duty"),
        ("ramesh.g@adityauniversity.edu", "Ramesh Goud", "+91 98491 11002", "DRV-AU-102", "AP05-2018-008314", today + timedelta(days=390), 9, "on_duty"),
        ("satish.b@adityauniversity.edu", "Satish Babu", "+91 98491 11003", "DRV-AU-103", "AP05-2015-002198", today + timedelta(days=275), 14, "on_duty"),
        ("kiran.k@adityauniversity.edu", "Kiran Kumar", "+91 98491 11004", "DRV-AU-104", "AP05-2019-011542", today + timedelta(days=610), 7, "on_duty"),
        ("murali.m@adityauniversity.edu", "Murali Mohan", "+91 98491 11005", "DRV-AU-105", "AP05-2017-006220", today + timedelta(days=480), 10, "on_duty"),
        ("prasad.v@adityauniversity.edu", "Prasad Varma", "+91 98491 11006", "DRV-AU-106", "AP05-2020-013905", today + timedelta(days=710), 6, "on_duty"),
        ("narasimha@adityauniversity.edu", "Narasimha Rao", "+91 98491 11007", "DRV-AU-107", "AP05-2016-007701", today + timedelta(days=440), 11, "available"),
    ]
    drivers = []
    for email, name, phone, code, lic, exp, yrs, st in driver_specs:
        u = User(email=email, password_hash=hash_password("Driver@123"), full_name=name, role="driver", phone=phone, is_demo=True)
        db.add(u)
        db.flush()
        d = Driver(
            user_id=u.id,
            employee_code=code,
            license_number=lic,
            license_expiry=exp,
            experience_years=yrs,
            shift="Morning & Evening",
            status=st,
            emergency_contact="+91 98480 31199",
            is_demo=True,
        )
        db.add(d)
        db.flush()
        drivers.append(d)

    # 3. Vehicles (Andhra Pradesh plates around Aditya University Surampalem)
    # baseline_occupied sets realistic live occupancy for reproducible demo scenarios
    vehicle_specs = [
        # (code, reg, model, cap, baseline_occ, yr, fuel, status, drv, cost, lat, lon, spd, loc_age_sec, gps_src, stat_mins)
        ("AU-BUS-01", "AP 39 AB 1234", "Tata Starbus Ultra 50S", 50, 41, 2024, "Diesel", "active", drivers[0].id, 78000, 17.0585, 82.1380, 34.0, 20, "demo_scenario", None),
        ("AU-BUS-02", "AP 39 CD 5678", "Ashok Leyland Oyster 50S", 50, 50, 2023, "Diesel", "active", drivers[1].id, 76000, 17.0245, 82.1782, 28.0, 18, "demo_scenario", None),
        ("AU-BUS-03", "AP 39 EF 9012", "Eicher Skyline Pro 45S", 45, 32, 2022, "CNG", "active", drivers[2].id, 65000, 17.0725, 82.1045, 0.0, 15, "demo_scenario", 11),
        ("AU-BUS-04", "AP 39 GH 3456", "Tata Starbus 48S", 48, 29, 2021, "Diesel", "breakdown", drivers[3].id, 84000, 17.0410, 81.9950, 0.0, 40, "demo_scenario", 18),
        ("AU-BUS-05", "AP 39 IJ 7890", "Ashok Leyland Sunshine 44S", 44, 24, 2023, "Electric", "active", drivers[4].id, 52000, 17.0190, 81.9120, 31.0, 22, "demo_scenario", None),
        ("AU-BUS-06", "AP 39 KL 2345", "Tata Starbus Ultra 50S", 50, 35, 2022, "Diesel", "active", drivers[5].id, 73000, 17.0810, 82.2210, 22.0, 840, "demo_scenario", None),  # 14 min stale GPS
        ("AU-BUS-07", "AP 39 MN 6789", "Ashok Leyland Reserve 50S", 50, 0, 2024, "Diesel", "reserve", drivers[6].id, 38000, None, None, None, None, None, None),
    ]
    vehicles = []
    for code, reg, model, cap, b_occ, yr, fuel, st, drv_id, cost, lat, lon, spd, age_sec, src, stat_m in vehicle_specs:
        loc_at = (now - timedelta(seconds=age_sec)) if age_sec is not None else None
        stat_since = (now - timedelta(minutes=stat_m)) if stat_m is not None else None
        v = Vehicle(
            vehicle_code=code,
            registration_number=reg,
            model=model,
            total_seats=cap,
            baseline_occupied=b_occ,
            manufacture_year=yr,
            fuel_type=fuel,
            status=st,
            driver_id=drv_id,
            nearly_full_threshold_pct=80.0,
            odometer_km=28000 + len(vehicles) * 11400,
            monthly_operating_cost=cost,
            gps_source=src,
            last_latitude=lat,
            last_longitude=lon,
            last_speed_kmh=spd,
            last_location_at=loc_at,
            stationary_since=stat_since,
            is_demo=True,
        )
        db.add(v)
        db.flush()
        vehicles.append(v)

    # Maintenance logs
    for idx, v in enumerate(vehicles[:6]):
        db.add(VehicleMaintenance(
            vehicle_id=v.id,
            maintenance_type="periodic_service" if idx != 3 else "engine",
            service_date=today - timedelta(days=20 + idx * 9),
            next_due_date=today + timedelta(days=60 - idx * 11),
            cost=12500 + idx * 3200,
            vendor="Sri Sai Commercial Fleet Workshop, Kakinada",
            status="completed" if idx != 3 else "in_progress",
            notes="Scheduled fitness inspection passed." if idx != 3 else "Coolant pump failure reported en route.",
            is_demo=True,
        ))

    # 4. Stops (real Aditya University Surampalem corridor coordinates in Andhra Pradesh)
    stop_defs = {
        "AU-MAIN": ("AU Main Gate Terminal", 17.0894, 82.0668, 220, "Cotton Bhavan Bus Bay", True),
        # Kakinada Corridor
        "KKD-JNT": ("Kakinada JNTUK Arch", 16.9790, 82.2400, 160, "Main Highway Shelter", False),
        "KKD-BHP": ("Bhanugudi Junction", 16.9685, 82.2385, 160, "East Gate Plaza", False),
        "SML-CTR": ("Samalkota Clock Tower", 17.0532, 82.1743, 160, "Railway Link Road", False),
        "PDL-BYP": ("Peddapuram Bypass", 17.0772, 82.1380, 150, "ADB Road Junction", False),
        "RGN-X": ("Rajanagaram Cross", 17.0715, 81.9150, 160, "NH-16 Bus Stop", False),
        # Rajahmundry Corridor
        "RJY-KOT": ("Rajahmundry Kotipalli Bus Stand", 17.0005, 81.8040, 180, "Platform 4", False),
        "RJY-MOR": ("Morampudi Junction", 17.0052, 81.8255, 160, "NH-16 Flyover Bay", False),
        "RJY-DVL": ("Diwancheruvu Gate", 17.0398, 81.8592, 160, "Bypass Shelter", False),
        # Pithapuram Corridor
        "PTP-BS": ("Pithapuram Bus Stand", 17.1165, 82.2535, 160, "Town Main Bay", False),
        "GLL-RD": ("Gollaprolu Highway Stop", 17.1520, 82.2880, 150, "NH Crossing", False),
        "MDK-JNC": ("Medapadu Junction", 17.0810, 82.2210, 150, "Samalkota Link", False),
        # Ramachandrapuram Corridor
        "RCP-STD": ("Ramachandrapuram Stand", 16.8361, 82.0289, 170, "Main Depot", False),
        "MDP-CTR": ("Mandapeta Centre", 16.8632, 81.9301, 160, "Clock Tower", False),
        "ANP-X": ("Anaparthi Crossing", 16.9388, 81.9585, 160, "Canal Bridge", False),
    }
    stops = {}
    for code, (name, lat, lon, rad, lm, term) in stop_defs.items():
        st = Stop(stop_code=code, name=name, latitude=lat, longitude=lon, geofence_radius_m=rad, landmark=lm, is_campus_terminal=term)
        db.add(st)
        db.flush()
        stops[code] = st

    # 5. Routes
    route_defs = [
        ("AU-R01", "Kakinada – Samalkota – Surampalem Express", "Kakinada", vehicles[0].id, "06:45", "16:45", 29.4, 52, [
            ("KKD-BHP", "06:45", "17:38", 0.0),
            ("KKD-JNT", "06:55", "17:28", 2.1),
            ("SML-CTR", "07:14", "17:10", 13.8),
            ("PDL-BYP", "07:28", "16:56", 20.6),
            ("AU-MAIN", "07:45", "16:45", 29.4),
        ]),
        ("AU-R02", "Kakinada – Samalkota Relief Express", "Kakinada", vehicles[1].id, "06:50", "16:50", 29.4, 50, [
            ("KKD-BHP", "06:50", "17:42", 0.0),
            ("KKD-JNT", "07:00", "17:32", 2.1),
            ("SML-CTR", "07:18", "17:14", 13.8),
            ("PDL-BYP", "07:32", "17:00", 20.6),
            ("AU-MAIN", "07:50", "16:50", 29.4),
        ]),
        ("AU-R03", "Peddapuram – ADB Road Link", "Kakinada", vehicles[2].id, "07:15", "16:55", 14.5, 32, [
            ("SML-CTR", "07:15", "17:26", 0.0),
            ("PDL-BYP", "07:28", "17:12", 6.2),
            ("AU-MAIN", "07:47", "16:55", 14.5),
        ]),
        ("AU-R04", "Rajahmundry – Diwancheruvu Express", "Rajahmundry", vehicles[3].id, "06:35", "16:40", 38.2, 62, [
            ("RJY-KOT", "06:35", "17:45", 0.0),
            ("RJY-MOR", "06:48", "17:32", 3.6),
            ("RJY-DVL", "07:05", "17:15", 11.4),
            ("RGN-X", "07:22", "16:58", 21.8),
            ("AU-MAIN", "07:45", "16:40", 38.2),
        ]),
        ("AU-R05", "Rajahmundry Bypass Shuttle", "Rajahmundry", vehicles[4].id, "06:42", "16:48", 36.0, 58, [
            ("RJY-MOR", "06:42", "17:42", 0.0),
            ("RJY-DVL", "06:58", "17:26", 7.8),
            ("RGN-X", "07:18", "17:06", 18.2),
            ("AU-MAIN", "07:40", "16:48", 36.0),
        ]),
        ("AU-R06", "Pithapuram – Gollaprolu Corridor", "Pithapuram", vehicles[5].id, "06:50", "16:50", 26.8, 48, [
            ("PTP-BS", "06:50", "17:38", 0.0),
            ("GLL-RD", "07:04", "17:24", 6.4),
            ("MDK-JNC", "07:18", "17:10", 14.2),
            ("AU-MAIN", "07:40", "16:50", 26.8),
        ]),
    ]
    routes = []
    for rcode, rname, zone, vid, mdep, edep, dist, dur, rs_list in route_defs:
        r = Route(
            route_code=rcode,
            name=rname,
            corridor_zone=zone,
            description=f"Official Aditya University {zone} corridor serving morning and evening sessions.",
            assigned_vehicle_id=vid,
            morning_departure=mdep,
            evening_departure=edep,
            distance_km=dist,
            estimated_duration_min=dur,
            corridor_tolerance_m=350.0,
            is_active=True,
            is_demo=True,
        )
        db.add(r)
        db.flush()
        for seq, (scode, mt, et, dkm) in enumerate(rs_list, start=1):
            db.add(RouteStop(route_id=r.id, stop_id=stops[scode].id, sequence_order=seq, morning_time=mt, evening_time=et, distance_from_start_km=dkm))
        routes.append(r)
    db.flush()

    # 6. Students with opaque QR tokens (ZERO PII inside QR tokens!)
    student_specs = [
        # Demo primary student -> Scenario 1 (assigned to AU-BUS-01 at 41/50 -> scan makes 42/50)
        ("student@adityauniversity.edu", "Sravani Chitturi", "+91 97011 40101", "24A91A0501", "AUQR-7F2A91C4B801D3E5", "Computer Science & Engg.", 5, 0, "SML-CTR", "A-12", "active", True),
        # Scenario 2 student -> assigned to FULL bus AP 39 CD 5678 (50/50) -> QR scan recommends AP 39 AB 1234 / EF 9012!
        ("karthik.v@adityauniversity.edu", "Karthik Velpuri", "+91 97011 40102", "24A91A0502", "AUQR-8C4B22D9E107A4F2", "Artificial Intelligence", 3, 1, "SML-CTR", "B-04", "active", True),
        ("bhavana.p@adityauniversity.edu", "Bhavana Palla", "+91 97011 40103", "24A91A0503", "AUQR-3D9E55A1C714B8F0", "ECE", 5, 0, "KKD-JNT", "A-18", "active", True),
        ("harsha.m@adityauniversity.edu", "Harsha Maddala", "+91 97011 40104", "24A91A0504", "AUQR-9B1F66E8D203C5A7", "Mechanical Engg.", 7, 1, "KKD-BHP", "C-02", "active", True),
        ("divya.s@adityauniversity.edu", "Divya Sunkara", "+91 97011 40105", "24A91A0505", "AUQR-5A7C88B4F912D6E1", "Data Science", 3, 2, "PDL-BYP", "A-06", "active", True),
        ("nikhil.k@adityauniversity.edu", "Nikhil Kotha", "+91 97011 40106", "24A91A0506", "AUQR-1E3D77A9B508F4C3", "Civil Engg.", 5, 3, "RJY-KOT", "B-09", "active", True),
        ("kavya.t@adityauniversity.edu", "Kavya Tadepalli", "+91 97011 40107", "24A91A0507", "AUQR-4F8B11C3E620A9D7", "CSE — Cyber Security", 3, 3, "RJY-DVL", "A-03", "active", True),
        ("sandeep.r@adityauniversity.edu", "Sandeep Raju", "+91 97011 40108", "24A91A0508", "AUQR-6C2A44D7F315E8B9", "EEE", 7, 4, "RGN-X", "B-11", "active", True),
        ("lakshmi.n@adityauniversity.edu", "Lakshmi Narayana", "+91 97011 40109", "24A91A0509", "AUQR-2D5E99B2A804C7F1", "IT", 5, 5, "PTP-BS", "A-09", "active", True),
        ("pranay.g@adityauniversity.edu", "Pranay Gutti", "+91 97011 40110", "24A91A0510", "AUQR-0A6F33C8D419B5E2", "MBA", 1, 5, "GLL-RD", "C-07", "active", False),
    ]
    students = []
    for email, name, phone, scode, qr, dept, sem, r_idx, pickup_code, seat, pstat, paid in student_specs:
        u = User(email=email, password_hash=hash_password("Student@123"), full_name=name, role="student", phone=phone, is_demo=True)
        db.add(u)
        db.flush()
        stu = Student(
            user_id=u.id,
            student_code=scode,
            qr_token=qr,
            qr_expires_at=now + timedelta(days=180),
            department=dept,
            semester=sem,
            academic_year="2026-27",
            guardian_name=f"Guardian of {name.split()[0]}",
            guardian_phone="+91 98480 55100",
            address=stops[pickup_code].name + ", Andhra Pradesh",
            pass_status=pstat,
            fee_paid=paid,
            annual_fee=22000.0,
            is_demo=True,
        )
        db.add(stu)
        db.flush()
        students.append(stu)
        route = routes[r_idx]
        db.add(StudentAllocation(
            student_id=stu.id,
            vehicle_id=route.assigned_vehicle_id,
            route_id=route.id,
            pickup_stop_id=stops[pickup_code].id,
            dropoff_stop_id=stops["AU-MAIN"].id,
            seat_label=seat,
            is_active=True,
        ))
    db.flush()

    # 7. Active Trips reflecting all 6 scenarios
    trip_statuses = [
        ("in_progress", "PDL-BYP", 4, 0, True, "On schedule along ADB Road."),
        ("in_progress", "SML-CTR", 3, 2, True, "Bus at FULL capacity (50/50). Alternative allocation armed."),
        ("stopped_unexpected", "PDL-BYP", 2, 11, True, "Stationary 11 min outside approved stop geofence."),
        ("breakdown", "RGN-X", 3, 18, True, "Engine coolant pump breakdown reported. Replacement requested."),
        ("deviated", "RGN-X", 3, 6, True, "Vehicle deviated ~1.4km south of NH-16 corridor."),
        ("delayed", "MDK-JNC", 3, 14, False, "GPS signal stale (14 min). Last known position near Medapadu."),
    ]
    trips = []
    for idx, (st, stop_code, seq, delay, gps_on, note) in enumerate(trip_statuses):
        v = vehicles[idx]
        r = routes[idx]
        t = Trip(
            trip_code=f"TRP-{today.strftime('%Y%m%d')}-AU0{idx+1}",
            vehicle_id=v.id,
            route_id=r.id,
            driver_id=drivers[idx].id,
            service_date=today,
            direction="morning",
            status=st,
            current_stop_id=stops[stop_code].id,
            current_stop_sequence=seq,
            started_at=now - timedelta(minutes=30 + idx * 4),
            delay_minutes=delay,
            gps_sharing_active=gps_on,
            notes=note,
            is_demo=True,
        )
        db.add(t)
        db.flush()
        trips.append(t)
        if v.last_latitude is not None:
            db.add(TripLocation(
                trip_id=t.id,
                vehicle_id=v.id,
                latitude=v.last_latitude,
                longitude=v.last_longitude,
                speed_kmh=v.last_speed_kmh,
                accuracy_m=12.0,
                source="demo_scenario",
                recorded_at=v.last_location_at,
            ))

    # 8. Seeded Incidents for Scenarios 3, 4, 5, 6
    db.add_all([
        Incident(
            incident_code="INC-2026-101",
            reported_by_role="system",
            vehicle_id=vehicles[2].id,
            route_id=routes[2].id,
            trip_id=trips[2].id,
            category="unexpected_stop",
            severity="high",
            title="Unexpected stop on AP 39 EF 9012 (11 min outside stop geofence)",
            description="Vehicle remained stationary near ADB Road culvert for 11 minutes outside any registered Aditya University bus stop geofence.",
            latitude=vehicles[2].last_latitude,
            longitude=vehicles[2].last_longitude,
            location_note="ADB Road, 1.8km west of Peddapuram",
            metric_value=11.0,
            status="open",
            created_at=now - timedelta(minutes=11),
            is_demo=True,
        ),
        Incident(
            incident_code="INC-2026-102",
            reported_by_user_id=drivers[3].user_id,
            reported_by_role="driver",
            vehicle_id=vehicles[3].id,
            route_id=routes[3].id,
            trip_id=trips[3].id,
            category="breakdown",
            subtype="engine",
            severity="critical",
            title="Engine coolant leak — breakdown on AP 39 GH 3456",
            description="Engine temperature spiked past threshold approaching Rajanagaram. Bus safely pulled to highway shoulder; requesting replacement vehicle.",
            latitude=vehicles[3].last_latitude,
            longitude=vehicles[3].last_longitude,
            location_note="NH-16 Shoulder near Rajanagaram",
            status="open",
            created_at=now - timedelta(minutes=18),
            is_demo=True,
        ),
        Incident(
            incident_code="INC-2026-103",
            reported_by_role="system",
            vehicle_id=vehicles[4].id,
            route_id=routes[4].id,
            trip_id=trips[4].id,
            category="route_deviation",
            severity="high",
            title="Route deviation detected on AP 39 IJ 7890 (1,420m off corridor)",
            description="Vehicle moved 1,420m south of the approved NH-16 corridor tolerance (350m) without prior supervisor clearance.",
            latitude=vehicles[4].last_latitude,
            longitude=vehicles[4].last_longitude,
            location_note="South bypass near Rajanagaram rural link",
            metric_value=1420.0,
            status="open",
            created_at=now - timedelta(minutes=8),
            is_demo=True,
        ),
        Incident(
            incident_code="INC-2026-104",
            reported_by_role="system",
            vehicle_id=vehicles[5].id,
            route_id=routes[5].id,
            trip_id=trips[5].id,
            category="gps_offline",
            severity="medium",
            title="GPS telemetry stale on AP 39 KL 2345 (14 min since last ping)",
            description="No fresh location received from driver device for 14 minutes. Displaying last known coordinates near Medapadu Junction.",
            latitude=vehicles[5].last_latitude,
            longitude=vehicles[5].last_longitude,
            location_note="Last known: Medapadu Junction",
            metric_value=14.0,
            status="acknowledged",
            created_at=now - timedelta(minutes=12),
            is_demo=True,
        ),
    ])

    # 9. Sample Attendance History (last 14 school days)
    for d_off in range(1, 15):
        adate = today - timedelta(days=d_off)
        if adate.weekday() == 6:
            continue
        for s_i, stu in enumerate(students):
            mod = (d_off * 5 + s_i * 3) % 13
            st_val = "absent" if mod == 0 else ("late" if mod == 4 else "present")
            db.add(Attendance(
                student_id=stu.id,
                route_id=routes[s_i % len(routes)].id,
                vehicle_id=vehicles[s_i % len(routes)].id,
                attendance_date=adate,
                direction="morning",
                status=st_val,
                boarding_time=None if st_val == "absent" else datetime.combine(adate, datetime.min.time()) + timedelta(hours=7, minutes=12),
                exit_time=None if st_val == "absent" else datetime.combine(adate, datetime.min.time()) + timedelta(hours=17, minutes=20),
                boarding_stop="Scheduled Stop",
                exit_stop="AU Main Gate Terminal",
                remarks="Demo attendance history",
                is_demo=True,
            ))

    # 10. Notifications
    db.add_all([
        Notification(
            title="Welcome to CampusRide — Aditya University",
            message="Use your university QR pass in the Student Portal during boarding. Real-time seat availability and smart alternative bus allocation are active.",
            audience_role="student",
            priority="informational",
            category="announcement",
            created_at=now - timedelta(hours=3),
            is_demo=True,
        ),
        Notification(
            title="AP 39 GH 3456 Breakdown — Replacement Pending",
            message="Rajahmundry Express (AU-R04) experienced an engine coolant leak. Supervisor is reviewing standby vehicle AP 39 MN 6789.",
            audience_role="supervisor",
            priority="critical",
            category="breakdown",
            created_at=now - timedelta(minutes=17),
            is_demo=True,
        ),
        Notification(
            title="AP 39 CD 5678 Operating at Full Capacity (50/50)",
            message="Smart Alternative Bus Allocation is active for additional commuters on Kakinada – Samalkota corridor.",
            audience_role="supervisor",
            priority="warning",
            category="overcrowding",
            created_at=now - timedelta(minutes=10),
            is_demo=True,
        ),
        Notification(
            title="Mandatory Pre-Trip GPS Sharing",
            message="Drivers must enable device location sharing when starting trips so the Supervisor Control Centre can monitor route adherence.",
            audience_role="driver",
            priority="warning",
            category="safety",
            created_at=now - timedelta(days=1),
            is_demo=True,
        ),
    ])

    # 11. Sample Lost Property & Emergency Alert
    db.add(LostPropertyReport(
        report_code="LP-2026-001",
        student_id=students[0].id,
        vehicle_id=vehicles[0].id,
        item_name="Blue Engineering Notebook",
        description="Left near seat A-12 after morning arrival at Cotton Bhavan bay.",
        lost_date=today - timedelta(days=1),
        status="open",
    ))

    db.add(SupervisorAction(
        supervisor_id=supervisor.id,
        actor_user_id=sup_user.id,
        action_type="ack_incident",
        target_entity="incident",
        target_id=4,
        summary="Acknowledged stale GPS alert on AP 39 KL 2345",
        reason="Checking mobile network coverage near Medapadu stretch.",
    ))

    # 12. Settings
    for k, v, desc in [
        ("university_name", "ADITYA UNIVERSITY", "Official university title"),
        ("control_room_phone", "+91 884 238 1100", "Bus Supervisor Central Control Desk"),
        ("emergency_helpline", "+91 884 238 1199", "24x7 Aditya Campus Security & SOS"),
        ("nearly_full_threshold_pct", "80", "Occupancy % threshold triggering 'Nearly Full'"),
        ("stop_geofence_meters", "150", "Approved stop geofence radius in meters"),
        ("unexpected_stop_minutes", "5", "Stationary minutes outside stop before alert"),
        ("route_corridor_meters", "350", "Max allowed route corridor deviation in meters"),
        ("gps_stale_seconds", "120", "Seconds before GPS location is marked stale"),
    ]:
        db.add(DepartmentSetting(key=k, value=v, description=desc))

    # 13. Financials (6 months)
    by, bm = today.year, today.month
    for m_ago, fuel, maint, sal, ins, rev, sub in [
        (5, 290000, 74000, 310000, 34000, 680000, 140000),
        (4, 282000, 68000, 310000, 34000, 695000, 140000),
        (3, 304000, 88000, 315000, 34000, 705000, 140000),
        (2, 295000, 62000, 315000, 34000, 720000, 140000),
        (1, 288000, 96000, 322000, 34000, 728000, 140000),
        (0, 276000, 82000, 322000, 34000, 740000, 140000),
    ]:
        m = bm - m_ago
        y = by
        while m <= 0:
            m += 12
            y -= 1
        ym = f"{y:04d}-{m:02d}"
        db.add_all([
            FinancialEntry(month=ym, category="fuel", entry_type="expense", amount=fuel, is_demo=True),
            FinancialEntry(month=ym, category="maintenance", entry_type="expense", amount=maint, is_demo=True),
            FinancialEntry(month=ym, category="salaries", entry_type="expense", amount=sal, is_demo=True),
            FinancialEntry(month=ym, category="insurance", entry_type="expense", amount=ins, is_demo=True),
            FinancialEntry(month=ym, category="pass_revenue", entry_type="revenue", amount=rev, is_demo=True),
            FinancialEntry(month=ym, category="subsidy", entry_type="revenue", amount=sub, is_demo=True),
        ])

    db.commit()
