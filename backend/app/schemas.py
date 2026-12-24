import re
from datetime import date
from typing import Any, List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _validate_email(v: str) -> str:
    cleaned = v.strip().lower()
    if not EMAIL_REGEX.match(cleaned):
        raise ValueError("Please enter a valid university email address.")
    return cleaned


class LoginRequest(BaseModel):
    email: str
    password: str = Field(..., min_length=4)
    _check_email = field_validator("email")(_validate_email)


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    full_name: str
    role: str
    phone: Optional[str] = None
    is_active: bool
    is_demo: bool
    student_code: Optional[str] = None
    employee_code: Optional[str] = None
    qr_token: Optional[str] = None
    department: Optional[str] = None


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserSummary


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=150)
    phone: Optional[str] = Field(None, max_length=40)
    guardian_name: Optional[str] = Field(None, max_length=150)
    guardian_phone: Optional[str] = Field(None, max_length=40)
    address: Optional[str] = Field(None, max_length=255)
    emergency_contact: Optional[str] = Field(None, max_length=64)


# ---------------- VEHICLE ----------------
class VehicleCreate(BaseModel):
    vehicle_code: str = Field(..., min_length=2, max_length=32)
    registration_number: str = Field(..., min_length=4, max_length=40)
    model: str = Field(..., min_length=2, max_length=120)
    total_seats: int = Field(50, ge=10, le=90)
    baseline_occupied: int = Field(0, ge=0, le=90)
    manufacture_year: Optional[int] = Field(2024, ge=2000, le=2030)
    fuel_type: str = Field("Diesel", max_length=32)
    status: str = Field("active", pattern="^(active|maintenance|out_of_service|reserve|breakdown)$")
    driver_id: Optional[int] = None
    nearly_full_threshold_pct: float = Field(80.0, ge=50.0, le=100.0)
    odometer_km: int = Field(0, ge=0)
    monthly_operating_cost: float = Field(72000.0, ge=0)


class VehicleUpdate(BaseModel):
    registration_number: Optional[str] = Field(None, min_length=4, max_length=40)
    model: Optional[str] = None
    total_seats: Optional[int] = Field(None, ge=10, le=90)
    baseline_occupied: Optional[int] = Field(None, ge=0, le=90)
    fuel_type: Optional[str] = None
    status: Optional[str] = Field(None, pattern="^(active|maintenance|out_of_service|reserve|breakdown)$")
    driver_id: Optional[int] = None
    nearly_full_threshold_pct: Optional[float] = Field(None, ge=50.0, le=100.0)
    odometer_km: Optional[int] = Field(None, ge=0)
    monthly_operating_cost: Optional[float] = Field(None, ge=0)


# ---------------- QR SCAN & BOARDING ----------------
class QRScanRequest(BaseModel):
    qr_token: str = Field(..., min_length=4, max_length=80)
    mode: str = Field("board", pattern="^(board|exit)$")
    stop_id: Optional[int] = None
    trip_id: Optional[int] = None
    offline_sync: bool = False
    note: Optional[str] = None


class ManualBoardingRequest(BaseModel):
    student_id: int
    trip_id: int
    stop_id: Optional[int] = None
    mode: str = Field("board", pattern="^(board|exit)$")
    reason: str = Field(..., min_length=3, max_length=255)


# ---------------- GPS PING ----------------
class GPSPingRequest(BaseModel):
    trip_id: int
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    speed_kmh: Optional[float] = Field(None, ge=0, le=180)
    accuracy_m: Optional[float] = Field(None, ge=0, le=5000)
    source: str = Field("device_geolocation", max_length=40)


# ---------------- TRIP ----------------
class TripStartRequest(BaseModel):
    direction: str = Field("morning", pattern="^(morning|evening)$")
    route_id: Optional[int] = None
    notes: Optional[str] = None


class TripUpdateRequest(BaseModel):
    status: str = Field(..., pattern="^(scheduled|in_progress|delayed|stopped_unexpected|deviated|breakdown|completed|cancelled)$")
    current_stop_id: Optional[int] = None
    delay_minutes: Optional[int] = Field(None, ge=0, le=300)
    notes: Optional[str] = None


# ---------------- ALLOCATION & RESERVATION ----------------
class AllocationCreateRequest(BaseModel):
    student_id: int
    vehicle_id: int
    route_id: int
    pickup_stop_id: Optional[int] = None
    dropoff_stop_id: Optional[int] = None
    seat_label: Optional[str] = Field(None, max_length=16)
    reason: Optional[str] = None


class ReservationReviewRequest(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject|override)$")
    override_vehicle_id: Optional[int] = None
    reason: str = Field(..., min_length=3, max_length=255)


class BreakdownReplaceRequest(BaseModel):
    replacement_vehicle_id: int
    reason: str = Field(..., min_length=3, max_length=255)
    notify_students: bool = True


# ---------------- INCIDENTS & EMERGENCY ----------------
class IncidentCreate(BaseModel):
    category: str = Field(..., pattern="^(breakdown|delay|unexpected_stop|route_deviation|overcrowding|gps_offline|safety|conduct|medical|road_obstruction|other)$")
    subtype: Optional[str] = Field(None, max_length=64)
    severity: str = Field("medium", pattern="^(low|medium|high|critical)$")
    title: str = Field(..., min_length=3, max_length=180)
    description: str = Field(..., min_length=5, max_length=2000)
    location_note: Optional[str] = Field(None, max_length=220)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_confidential: bool = False
    vehicle_id: Optional[int] = None
    route_id: Optional[int] = None
    trip_id: Optional[int] = None


class IncidentActionRequest(BaseModel):
    status: str = Field(..., pattern="^(open|acknowledged|investigating|resolved|dismissed)$")
    resolution_notes: Optional[str] = None
    driver_instruction: Optional[str] = None


class EmergencyCreateRequest(BaseModel):
    alert_type: str = Field("sos", pattern="^(sos|accident|medical|security)$")
    message: str = Field(..., min_length=4, max_length=1000)
    location_note: Optional[str] = Field(None, max_length=220)
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class EmergencyActionRequest(BaseModel):
    status: str = Field(..., pattern="^(acknowledged|resolved)$")
    response_note: Optional[str] = None


class LostPropertyCreateRequest(BaseModel):
    item_name: str = Field(..., min_length=2, max_length=120)
    description: str = Field(..., min_length=5, max_length=1000)
    vehicle_id: Optional[int] = None
    lost_date: Optional[date] = None


class DriverMessageRequest(BaseModel):
    vehicle_id: int
    title: str = Field(..., min_length=3, max_length=150)
    message: str = Field(..., min_length=3, max_length=1000)
    priority: str = Field("warning", pattern="^(informational|warning|critical)$")


class NotificationCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=180)
    message: str = Field(..., min_length=5, max_length=2000)
    audience_role: str = Field("all", pattern="^(all|student|driver|supervisor|management)$")
    priority: str = Field("informational", pattern="^(informational|warning|critical)$")
    category: str = Field("announcement", max_length=40)


class SettingsUpdateRequest(BaseModel):
    settings: dict[str, Any]
