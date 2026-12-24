"""Secure one-time CLI utility to create the first real Bus Supervisor or
College Management account in production (PostgreSQL / Neon) without seeding demo data.

Usage (from backend/):
  DATABASE_URL="<neon-url>" ENVIRONMENT=production JWT_SECRET_KEY="<secret>" \
    python3 scripts/bootstrap_account.py

Prompts interactively for name, email, role, phone, and password (via getpass).
Never prints passwords or database credentials.
"""
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.auth import hash_password  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import BusSupervisor, User  # noqa: E402


def main():
    Base.metadata.create_all(bind=engine)
    print("CampusRide — Secure Initial Account Bootstrap (Production)")
    print("Allowed roles: supervisor | management")
    role = input("Role [supervisor]: ").strip().lower() or "supervisor"
    if role not in ("supervisor", "management"):
        print("Error: Role must be 'supervisor' or 'management'.")
        sys.exit(1)

    full_name = input("Full name: ").strip()
    email = input("University email: ").strip().lower()
    phone = input("Phone number (optional): ").strip() or None
    emp_code = None
    if role == "supervisor":
        emp_code = input("Supervisor employee code [SUP-AU-01]: ").strip().upper() or "SUP-AU-01"

    password = getpass.getpass("Password (min 10 characters): ")
    confirm = getpass.getpass("Confirm password: ")
    if len(password) < 10:
        print("Error: Password must be at least 10 characters long.")
        sys.exit(1)
    if password != confirm:
        print("Error: Passwords do not match.")
        sys.exit(1)
    if not full_name or "@" not in email:
        print("Error: Valid full name and email are required.")
        sys.exit(1)

    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.email == email).first()
        if existing:
            print(f"Account already exists for {email} (role: {existing.role}). No changes made.")
            return

        user = User(
            email=email,
            password_hash=hash_password(password),
            full_name=full_name,
            role=role,
            phone=phone,
            is_active=True,
            is_demo=False,
        )
        db.add(user)
        db.flush()

        if role == "supervisor":
            db.add(BusSupervisor(
                user_id=user.id,
                employee_code=emp_code,
                zone="All Aditya University Corridors",
                shift="06:00 – 21:00 IST",
                is_demo=False,
            ))

        db.commit()
        print(f"Created real {role} account for {email} (is_demo=False).")
    finally:
        db.close()


if __name__ == "__main__":
    main()
