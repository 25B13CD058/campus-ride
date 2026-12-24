from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user, verify_password
from app.database import get_db
from app.models import User
from app.schemas import LoginRequest, LoginResponse, UserSummary

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def build_user_summary(user: User) -> UserSummary:
    student = user.student_profile
    driver = user.driver_profile
    supervisor = user.supervisor_profile
    return UserSummary(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        phone=user.phone,
        is_active=user.is_active,
        is_demo=user.is_demo,
        student_code=student.student_code if student else None,
        qr_token=student.qr_token if student else None,
        employee_code=(
            driver.employee_code if driver else (supervisor.employee_code if supervisor else None)
        ),
        department=(
            student.department if student else (
                "Fleet Operations" if user.role in ("driver", "supervisor") else "University Management"
            )
        ),
    )


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email address or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account deactivated. Contact the Bus Supervisor Control Desk.",
        )
    token = create_access_token(user_id=user.id, role=user.role, email=user.email)
    return LoginResponse(access_token=token, user=build_user_summary(user))


@router.get("/me", response_model=UserSummary)
def get_me(current_user: User = Depends(get_current_user)):
    return build_user_summary(current_user)
