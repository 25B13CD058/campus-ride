import logging
import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

logger = logging.getLogger(__name__)

UNIVERSITY_NAME = "ADITYA UNIVERSITY"
APP_NAME = "CampusRide API"
APP_VERSION = "2.0.0"

_TRUE_VALUES = {"1", "true", "yes", "on"}
_FALSE_VALUES = {"0", "false", "no", "off"}
_DISALLOWED_SECRETS = {
    "changeme",
    "change-me",
    "secret",
    "dev-secret",
    "campusride-aditya-university-dev-secret-change-in-production-2026",
    "campusride-institutional-dev-secret-change-in-production-2026",
}


def _parse_bool(raw: str | None, default: bool) -> bool:
    if raw is None or raw.strip() == "":
        return default
    lowered = raw.strip().lower()
    if lowered in _TRUE_VALUES:
        return True
    if lowered in _FALSE_VALUES:
        return False
    raise ValueError(f"Invalid boolean environment value: {raw!r}. Use true/false.")


def _normalize_database_url(raw_url: str) -> str:
    # Normalize legacy PaaS postgres:// scheme and bind explicit psycopg2 driver for SQLAlchemy 2.1+
    if raw_url.startswith("postgres://"):
        raw_url = raw_url.replace("postgres://", "postgresql://", 1)
    if raw_url.startswith("postgresql://"):
        return raw_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return raw_url


def _resolve_access_token_minutes() -> int:
    raw = os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "720")
    try:
        value = int(raw)
    except ValueError as exc:
        raise RuntimeError(f"ACCESS_TOKEN_EXPIRE_MINUTES must be an integer, got {raw!r}.") from exc
    if value <= 0:
        raise RuntimeError("ACCESS_TOKEN_EXPIRE_MINUTES must be greater than zero.")
    return value


def _load_jwt_secret(is_production: bool) -> str:
    raw_secret = (os.getenv("JWT_SECRET_KEY") or "").strip()
    if is_production:
        if not raw_secret:
            raise RuntimeError(
                "JWT_SECRET_KEY must be set when ENVIRONMENT=production."
            )
        if raw_secret.lower() in _DISALLOWED_SECRETS:
            raise RuntimeError(
                "JWT_SECRET_KEY cannot use a known placeholder or development secret in production."
            )
        if len(raw_secret) < 32:
            raise RuntimeError(
                "JWT_SECRET_KEY must be at least 32 characters long in production."
            )
        return raw_secret

    if raw_secret:
        if raw_secret.lower() in _DISALLOWED_SECRETS or len(raw_secret) < 32:
            logger.warning(
                "Weak or placeholder JWT_SECRET_KEY detected in %s mode. Use a 32+ character secret before deploying.",
                ENVIRONMENT,
            )
        return raw_secret

    logger.warning(
        "JWT_SECRET_KEY is not set in %s mode; generating an ephemeral process-local key. "
        "Sessions will reset on server restart.",
        ENVIRONMENT,
    )
    return secrets.token_urlsafe(48)


ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
IS_PRODUCTION = ENVIRONMENT == "production"

# Demo seeding defaults to False in production and True in local development/tests
DEMO_MODE = _parse_bool(os.getenv("DEMO_MODE"), default=not IS_PRODUCTION)

# PostgreSQL in production via DATABASE_URL; SQLite fallback only outside production
_raw_db_url = (os.getenv("DATABASE_URL") or "").strip()
if _raw_db_url:
    DATABASE_URL = _normalize_database_url(_raw_db_url)
elif IS_PRODUCTION:
    raise RuntimeError(
        "DATABASE_URL must be explicitly set when ENVIRONMENT=production (PostgreSQL recommended)."
    )
else:
    DATABASE_URL = f"sqlite:///{BASE_DIR / 'campusride.db'}"

JWT_SECRET_KEY = _load_jwt_secret(IS_PRODUCTION)
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = _resolve_access_token_minutes()

# Operational thresholds (configurable at runtime via DepartmentSetting too)
DEFAULT_NEARLY_FULL_PCT = 80.0
DEFAULT_STOP_GEOFENCE_METERS = 150.0
DEFAULT_UNEXPECTED_STOP_SECONDS = 300  # 5 minutes
DEFAULT_ROUTE_CORRIDOR_METERS = 350.0
DEFAULT_GPS_STALE_SECONDS = 120  # 2 minutes
DEFAULT_RESERVATION_TTL_MINUTES = 20

_default_cors = (
    ""
    if IS_PRODUCTION
    else "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8001,http://127.0.0.1:8001"
)
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", _default_cors).split(",")
    if origin.strip()
]
if IS_PRODUCTION and "*" in CORS_ORIGINS:
    raise RuntimeError("CORS_ORIGINS cannot contain '*' in production when credentials are enabled.")
