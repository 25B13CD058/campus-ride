from datetime import datetime, date, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(180), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(150), nullable=False)
    role = Column(String(32), nullable=False, index=True)  # student | driver | supervisor | management
    phone = Column(String(40), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    student_profile = relationship("Student", back_populates="user", uselist=False, cascade="all, delete-orphan")
    driver_profile = relationship("Driver", back_populates="user", uselist=False, cascade="all, delete-orphan")
    supervisor_profile = relationship("BusSupervisor", back_populates="user", uselist=False, cascade="all, delete-orphan")


class BusSupervisor(Base):
    __tablename__ = "bus_supervisors"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    employee_code = Column(String(32), unique=True, nullable=False, index=True)
    zone = Column(String(100), default="All Aditya University Corridors", nullable=False)
    desk_extension = Column(String(32), nullable=True)
    shift = Column(String(40), default="06:00 – 21:00 IST", nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)

    user = relationship("User", back_populates="supervisor_profile")
    actions = relationship("SupervisorAction", back_populates="supervisor")


class Driver(Base):
    __tablename__ = "drivers"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    employee_code = Column(String(32), unique=True, nullable=False, index=True)
    license_number = Column(String(64), unique=True, nullable=False)
    license_expiry = Column(Date, nullable=False)
    experience_years = Column(Integer, default=4, nullable=False)
    shift = Column(String(40), default="Morning & Evening", nullable=False)
    status = Column(String(32), default="available", nullable=False)  # available | on_duty | on_leave | absent | inactive
    emergency_contact = Column(String(64), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)

    user = relationship("User", back_populates="driver_profile")
    assigned_vehicle = relationship("Vehicle", back_populates="driver", uselist=False)
    trips = relationship("Trip", back_populates="driver")


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_code = Column(String(32), unique=True, nullable=False, index=True)  # e.g., AU-BUS-01
    registration_number = Column(String(40), unique=True, nullable=False, index=True)  # e.g., AP 39 AB 1234
    model = Column(String(120), nullable=False)
    total_seats = Column(Integer, nullable=False, default=50)
    # Seeded / manual baseline occupancy count synced with real BoardingRecords
    baseline_occupied = Column(Integer, nullable=False, default=0)
    manufacture_year = Column(Integer, nullable=True)
    fuel_type = Column(String(32), default="Diesel", nullable=False)
    status = Column(String(32), default="active", nullable=False)  # active | maintenance | out_of_service | reserve | breakdown
    driver_id = Column(Integer, ForeignKey("drivers.id", ondelete="SET NULL"), unique=True, nullable=True)
    nearly_full_threshold_pct = Column(Float, default=80.0, nullable=False)
    odometer_km = Column(Integer, default=0, nullable=False)
    monthly_operating_cost = Column(Float, default=72000.0, nullable=False)
    # Actual latest reported GPS coordinates (only populated from genuine device updates or labelled demo scenarios)
    gps_source = Column(String(80), nullable=True)  # device_geolocation | demo_scenario | None
    last_latitude = Column(Float, nullable=True)
    last_longitude = Column(Float, nullable=True)
    last_speed_kmh = Column(Float, nullable=True)
    last_location_at = Column(DateTime, nullable=True)
    stationary_since = Column(DateTime, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)

    driver = relationship("Driver", back_populates="assigned_vehicle")
    routes = relationship("Route", back_populates="assigned_vehicle")
    allocations = relationship("StudentAllocation", back_populates="vehicle", foreign_keys="StudentAllocation.vehicle_id")
    trips = relationship("Trip", back_populates="vehicle")
    maintenance_records = relationship("VehicleMaintenance", back_populates="vehicle", cascade="all, delete-orphan")
    reservations = relationship("SeatReservation", back_populates="vehicle", foreign_keys="SeatReservation.vehicle_id", cascade="all, delete-orphan")


class VehicleMaintenance(Base):
    __tablename__ = "vehicle_maintenance"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True)
    maintenance_type = Column(String(64), nullable=False)  # periodic_service | brake | engine | tyre | battery | fitness_cert
    service_date = Column(Date, nullable=False)
    next_due_date = Column(Date, nullable=True)
    cost = Column(Float, default=0.0, nullable=False)
    vendor = Column(String(120), nullable=True)
    status = Column(String(32), default="completed", nullable=False)  # scheduled | in_progress | completed
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)

    vehicle = relationship("Vehicle", back_populates="maintenance_records")


class Stop(Base):
    __tablename__ = "stops"

    id = Column(Integer, primary_key=True, index=True)
    stop_code = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(150), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    geofence_radius_m = Column(Float, default=150.0, nullable=False)
    landmark = Column(String(200), nullable=True)
    is_campus_terminal = Column(Boolean, default=False, nullable=False)

    route_stops = relationship("RouteStop", back_populates="stop")


class Route(Base):
    __tablename__ = "routes"

    id = Column(Integer, primary_key=True, index=True)
    route_code = Column(String(32), unique=True, nullable=False, index=True)  # e.g., AU-R01
    name = Column(String(150), nullable=False)
    corridor_zone = Column(String(80), nullable=False, default="Central")
    description = Column(Text, nullable=True)
    assigned_vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True)
    morning_departure = Column(String(10), nullable=False, default="07:15")
    evening_departure = Column(String(10), nullable=False, default="16:45")
    distance_km = Column(Float, default=18.0, nullable=False)
    estimated_duration_min = Column(Integer, default=45, nullable=False)
    corridor_tolerance_m = Column(Float, default=350.0, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)

    assigned_vehicle = relationship("Vehicle", back_populates="routes")
    route_stops = relationship("RouteStop", back_populates="route", order_by="RouteStop.sequence_order", cascade="all, delete-orphan")
    allocations = relationship("StudentAllocation", back_populates="route")
    trips = relationship("Trip", back_populates="route")


class RouteStop(Base):
    __tablename__ = "route_stops"
    __table_args__ = (
        UniqueConstraint("route_id", "sequence_order", name="uq_route_stop_seq"),
    )

    id = Column(Integer, primary_key=True, index=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="CASCADE"), nullable=False, index=True)
    stop_id = Column(Integer, ForeignKey("stops.id", ondelete="CASCADE"), nullable=False, index=True)
    sequence_order = Column(Integer, nullable=False)
    morning_time = Column(String(10), nullable=False)
    evening_time = Column(String(10), nullable=False)
    distance_from_start_km = Column(Float, default=0.0, nullable=False)

    route = relationship("Route", back_populates="route_stops")
    stop = relationship("Stop", back_populates="route_stops")


class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    student_code = Column(String(32), unique=True, nullable=False, index=True)  # e.g., 24A91A0501
    # Opaque QR identity token — contains NO personal info or passwords
    qr_token = Column(String(80), unique=True, nullable=False, index=True)
    qr_expires_at = Column(DateTime, nullable=True)
    department = Column(String(120), nullable=False)
    semester = Column(Integer, nullable=False, default=1)
    academic_year = Column(String(20), nullable=False, default="2026-27")
    guardian_name = Column(String(150), nullable=True)
    guardian_phone = Column(String(40), nullable=True)
    address = Column(String(255), nullable=True)
    pass_status = Column(String(32), default="active", nullable=False)  # active | suspended | expired | pending
    fee_paid = Column(Boolean, default=True, nullable=False)
    annual_fee = Column(Float, default=22000.0, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)

    user = relationship("User", back_populates="student_profile")
    allocation = relationship("StudentAllocation", back_populates="student", uselist=False, cascade="all, delete-orphan")
    boarding_records = relationship("BoardingRecord", back_populates="student", cascade="all, delete-orphan")
    attendance_records = relationship("Attendance", back_populates="student", cascade="all, delete-orphan")
    reservations = relationship("SeatReservation", back_populates="student", cascade="all, delete-orphan")


class StudentAllocation(Base):
    __tablename__ = "student_allocations"
    __table_args__ = (
        UniqueConstraint("student_id", name="uq_student_allocation_student"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True)
    reassigned_from_vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="CASCADE"), nullable=False, index=True)
    pickup_stop_id = Column(Integer, ForeignKey("stops.id", ondelete="SET NULL"), nullable=True)
    dropoff_stop_id = Column(Integer, ForeignKey("stops.id", ondelete="SET NULL"), nullable=True)
    seat_label = Column(String(16), nullable=True)
    reassignment_reason = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    allocated_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    student = relationship("Student", back_populates="allocation")
    vehicle = relationship("Vehicle", back_populates="allocations", foreign_keys=[vehicle_id])
    reassigned_from = relationship("Vehicle", foreign_keys=[reassigned_from_vehicle_id])
    route = relationship("Route", back_populates="allocations")
    pickup_stop = relationship("Stop", foreign_keys=[pickup_stop_id])
    dropoff_stop = relationship("Stop", foreign_keys=[dropoff_stop_id])


class Trip(Base):
    __tablename__ = "trips"

    id = Column(Integer, primary_key=True, index=True)
    trip_code = Column(String(40), unique=True, nullable=False, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="CASCADE"), nullable=False, index=True)
    driver_id = Column(Integer, ForeignKey("drivers.id", ondelete="SET NULL"), nullable=True, index=True)
    service_date = Column(Date, default=date.today, nullable=False, index=True)
    direction = Column(String(16), default="morning", nullable=False)  # morning | evening
    status = Column(String(32), default="scheduled", nullable=False)  # scheduled | in_progress | delayed | stopped_unexpected | deviated | breakdown | completed | cancelled
    current_stop_id = Column(Integer, ForeignKey("stops.id", ondelete="SET NULL"), nullable=True)
    current_stop_sequence = Column(Integer, default=0, nullable=False)
    started_at = Column(DateTime, nullable=True)
    ended_at = Column(DateTime, nullable=True)
    delay_minutes = Column(Integer, default=0, nullable=False)
    reconciled = Column(Boolean, default=False, nullable=False)
    reconciliation_note = Column(String(255), nullable=True)
    gps_sharing_active = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)

    vehicle = relationship("Vehicle", back_populates="trips")
    route = relationship("Route", back_populates="trips")
    driver = relationship("Driver", back_populates="trips")
    current_stop = relationship("Stop", foreign_keys=[current_stop_id])
    locations = relationship("TripLocation", back_populates="trip", cascade="all, delete-orphan")
    boarding_records = relationship("BoardingRecord", back_populates="trip")


class TripLocation(Base):
    __tablename__ = "trip_locations"

    id = Column(Integer, primary_key=True, index=True)
    trip_id = Column(Integer, ForeignKey("trips.id", ondelete="CASCADE"), nullable=False, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    speed_kmh = Column(Float, nullable=True)
    accuracy_m = Column(Float, nullable=True)
    source = Column(String(40), default="device_geolocation", nullable=False)  # device_geolocation | demo_scenario
    recorded_at = Column(DateTime, default=utcnow, nullable=False, index=True)

    trip = relationship("Trip", back_populates="locations")


class BoardingRecord(Base):
    __tablename__ = "boarding_records"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    trip_id = Column(Integer, ForeignKey("trips.id", ondelete="CASCADE"), nullable=False, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True)
    scan_method = Column(String(32), default="qr", nullable=False)  # qr | manual_supervisor | offline_sync
    qr_token_used = Column(String(80), nullable=True)
    boarding_stop_id = Column(Integer, ForeignKey("stops.id", ondelete="SET NULL"), nullable=True)
    boarding_stop_name = Column(String(150), nullable=True)
    boarded_at = Column(DateTime, default=utcnow, nullable=False)
    exit_stop_id = Column(Integer, ForeignKey("stops.id", ondelete="SET NULL"), nullable=True)
    exit_stop_name = Column(String(150), nullable=True)
    exited_at = Column(DateTime, nullable=True)
    status = Column(String(24), default="boarded", nullable=False)  # boarded | exited | pending_verification
    is_verified = Column(Boolean, default=True, nullable=False)
    recorded_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    notes = Column(String(255), nullable=True)

    student = relationship("Student", back_populates="boarding_records")
    trip = relationship("Trip", back_populates="boarding_records")


class SeatReservation(Base):
    __tablename__ = "seat_reservations"

    id = Column(Integer, primary_key=True, index=True)
    reservation_code = Column(String(32), unique=True, nullable=False, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    original_vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="SET NULL"), nullable=True)
    pickup_stop_id = Column(Integer, ForeignKey("stops.id", ondelete="SET NULL"), nullable=True)
    dropoff_stop_id = Column(Integer, ForeignKey("stops.id", ondelete="SET NULL"), nullable=True)
    reason = Column(String(255), nullable=False)
    status = Column(String(24), default="reserved", nullable=False)  # reserved | approved | rejected | fulfilled | expired | cancelled
    compatibility_score = Column(Float, default=0.0, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    reviewed_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    review_note = Column(String(255), nullable=True)

    student = relationship("Student", back_populates="reservations")
    vehicle = relationship("Vehicle", back_populates="reservations", foreign_keys=[vehicle_id])
    original_vehicle = relationship("Vehicle", foreign_keys=[original_vehicle_id])


class Attendance(Base):
    __tablename__ = "attendance"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    trip_id = Column(Integer, ForeignKey("trips.id", ondelete="SET NULL"), nullable=True, index=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="SET NULL"), nullable=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True)
    attendance_date = Column(Date, default=date.today, nullable=False, index=True)
    direction = Column(String(16), default="morning", nullable=False)
    status = Column(String(24), nullable=False, default="present")  # present | absent | late | missed_pickup
    boarding_time = Column(DateTime, nullable=True)
    exit_time = Column(DateTime, nullable=True)
    boarding_stop = Column(String(150), nullable=True)
    exit_stop = Column(String(150), nullable=True)
    remarks = Column(String(255), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)

    student = relationship("Student", back_populates="attendance_records")


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    incident_code = Column(String(32), unique=True, nullable=False, index=True)
    reported_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reported_by_role = Column(String(32), nullable=False)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True, index=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="SET NULL"), nullable=True)
    trip_id = Column(Integer, ForeignKey("trips.id", ondelete="SET NULL"), nullable=True)
    # breakdown | delay | unexpected_stop | route_deviation | overcrowding | gps_offline | safety | conduct | medical | road_obstruction | other
    category = Column(String(40), nullable=False, index=True)
    subtype = Column(String(64), nullable=True)  # mechanical | tyre | engine | fuel | battery | accident
    severity = Column(String(24), nullable=False, default="medium")  # low | medium | high | critical
    title = Column(String(180), nullable=False)
    description = Column(Text, nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_note = Column(String(220), nullable=True)
    metric_value = Column(Float, nullable=True)  # deviation meters OR stationary minutes
    replacement_vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True)
    is_confidential = Column(Boolean, default=False, nullable=False)
    status = Column(String(24), default="open", nullable=False)  # open | acknowledged | investigating | resolved | dismissed
    resolution_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    resolved_at = Column(DateTime, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)

    reported_by = relationship("User", foreign_keys=[reported_by_user_id])
    vehicle = relationship("Vehicle", foreign_keys=[vehicle_id])
    replacement_vehicle = relationship("Vehicle", foreign_keys=[replacement_vehicle_id])
    route = relationship("Route")


class EmergencyAlert(Base):
    __tablename__ = "emergency_alerts"

    id = Column(Integer, primary_key=True, index=True)
    alert_code = Column(String(32), unique=True, nullable=False, index=True)
    triggered_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    triggered_by_role = Column(String(32), nullable=False)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="SET NULL"), nullable=True)
    alert_type = Column(String(40), default="sos", nullable=False)  # sos | accident | medical | security
    message = Column(Text, nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_note = Column(String(220), nullable=True)
    status = Column(String(24), default="active", nullable=False)  # active | acknowledged | resolved
    acknowledged_at = Column(DateTime, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    response_note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)

    triggered_by = relationship("User", foreign_keys=[triggered_by_user_id])
    vehicle = relationship("Vehicle")


class LostPropertyReport(Base):
    __tablename__ = "lost_property_reports"

    id = Column(Integer, primary_key=True, index=True)
    report_code = Column(String(32), unique=True, nullable=False, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True)
    trip_id = Column(Integer, ForeignKey("trips.id", ondelete="SET NULL"), nullable=True)
    item_name = Column(String(120), nullable=False)
    description = Column(Text, nullable=False)
    lost_date = Column(Date, default=date.today, nullable=False)
    status = Column(String(24), default="open", nullable=False)  # open | found | returned | closed
    supervisor_note = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    student = relationship("Student")
    vehicle = relationship("Vehicle")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    audience_role = Column(String(32), nullable=False, default="all")  # all | student | driver | supervisor | management
    target_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    priority = Column(String(24), nullable=False, default="informational")  # informational | warning | critical
    category = Column(String(40), nullable=False, default="announcement")
    created_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)


class SupervisorAction(Base):
    __tablename__ = "supervisor_actions"

    id = Column(Integer, primary_key=True, index=True)
    supervisor_id = Column(Integer, ForeignKey("bus_supervisors.id", ondelete="SET NULL"), nullable=True)
    actor_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action_type = Column(String(64), nullable=False)  # approve_reassignment | replace_vehicle | ack_incident | resolve_deviation | driver_message | manual_boarding | replace_driver | scenario_run
    target_entity = Column(String(64), nullable=False)
    target_id = Column(Integer, nullable=True)
    summary = Column(String(255), nullable=False)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    supervisor = relationship("BusSupervisor", back_populates="actions")


class DepartmentSetting(Base):
    __tablename__ = "department_settings"

    id = Column(Integer, primary_key=True, index=True)
    key = Column(String(80), unique=True, nullable=False, index=True)
    value = Column(Text, nullable=False)
    description = Column(String(255), nullable=True)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class FinancialEntry(Base):
    __tablename__ = "financial_entries"

    id = Column(Integer, primary_key=True, index=True)
    month = Column(String(7), nullable=False, index=True)
    category = Column(String(40), nullable=False)
    entry_type = Column(String(16), nullable=False)
    amount = Column(Float, nullable=False)
    notes = Column(String(255), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)


# ---------------- ORCHESTRATION v3: DISRUPTION RECOVERY & ADAPTIVE SAFE-ROUTE ----------------
class RoadDisruption(Base):
    __tablename__ = "road_disruptions"

    id = Column(Integer, primary_key=True, index=True)
    disruption_code = Column(String(32), unique=True, nullable=False, index=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="SET NULL"), nullable=True, index=True)
    disruption_type = Column(String(40), nullable=False)  # congestion | road_closure | construction | accident | unsafe_segment | vehicle_restriction
    severity = Column(String(24), default="high", nullable=False)  # low | medium | high | critical
    segment_name = Column(String(160), nullable=False)
    description = Column(Text, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    radius_m = Column(Float, default=500.0, nullable=False)
    estimated_delay_min = Column(Integer, default=15, nullable=False)
    blocks_heavy_buses = Column(Boolean, default=False, nullable=False)
    safety_verified = Column(Boolean, default=False, nullable=False)
    data_source = Column(String(80), default="supervisor_report", nullable=False)  # supervisor_report | driver_report | traffic_provider | demo_scenario
    status = Column(String(24), default="active", nullable=False)  # active | cleared
    reported_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    cleared_at = Column(DateTime, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)

    route = relationship("Route")


class RouteRecommendation(Base):
    __tablename__ = "route_recommendations"

    id = Column(Integer, primary_key=True, index=True)
    recommendation_code = Column(String(32), unique=True, nullable=False, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True)
    route_id = Column(Integer, ForeignKey("routes.id", ondelete="CASCADE"), nullable=False, index=True)
    trip_id = Column(Integer, ForeignKey("trips.id", ondelete="SET NULL"), nullable=True)
    disruption_id = Column(Integer, ForeignKey("road_disruptions.id", ondelete="SET NULL"), nullable=True)
    current_segment = Column(String(160), nullable=False)
    recommended_name = Column(String(160), nullable=False)
    reason = Column(Text, nullable=False)
    data_label = Column(String(40), default="traffic_based", nullable=False)  # safety_verified | traffic_based
    original_eta_min = Column(Integer, nullable=False)
    recommended_eta_min = Column(Integer, nullable=False)
    time_saved_min = Column(Integer, nullable=False)
    original_distance_km = Column(Float, nullable=False)
    recommended_distance_km = Column(Float, nullable=False)
    route_score = Column(Float, nullable=False)
    # JSON-serialized score breakdown & candidate comparison + GeoJSON-style coordinate arrays
    score_breakdown_json = Column(Text, nullable=False)
    candidates_json = Column(Text, nullable=False)
    recommended_coords_json = Column(Text, nullable=False)
    driver_decision = Column(String(24), default="pending", nullable=False)  # pending | accepted | rejected
    driver_note = Column(String(255), nullable=True)
    decided_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)

    vehicle = relationship("Vehicle")
    route = relationship("Route")
    disruption = relationship("RoadDisruption")


class RedistributionPlan(Base):
    __tablename__ = "redistribution_plans"

    id = Column(Integer, primary_key=True, index=True)
    plan_code = Column(String(32), unique=True, nullable=False, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True)
    source_vehicle_id = Column(Integer, ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True)
    disruption_type = Column(String(40), default="breakdown", nullable=False)  # breakdown | driver_absence | cancellation | overcrowding | missed_pickup
    affected_students_count = Column(Integer, nullable=False, default=0)
    assigned_students_count = Column(Integer, nullable=False, default=0)
    shortage_count = Column(Integer, nullable=False, default=0)
    plan_json = Column(Text, nullable=False)  # multi-bus allocation groups + per-student mapping
    summary = Column(Text, nullable=False)
    status = Column(String(24), default="proposed", nullable=False)  # proposed | approved | executed | rejected
    approved_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approval_note = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    executed_at = Column(DateTime, nullable=True)

    source_vehicle = relationship("Vehicle")
    incident = relationship("Incident")
