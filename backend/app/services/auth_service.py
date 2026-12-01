import uuid
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.models.user import User, UserPreferences, UserSession, PasswordResetToken
from app.schemas.user import UserCreate, UserOut, AuthTokens, AuthResponse, LoginRequest, ForgotPasswordRequest, ResetPasswordRequest
from app.core.security import get_password_hash, verify_password, create_access_token, create_refresh_token
from app.core.exceptions import BadRequestException, UnauthorizedException, NotFoundException


class AuthService:
    @staticmethod
    def register_user(db: Session, payload: UserCreate) -> AuthResponse:
        existing = db.query(User).filter(User.email == payload.email.lower().strip()).first()
        if existing:
            raise BadRequestException("An account with this email address already exists")

        user = User(
            id=str(uuid.uuid4()),
            email=payload.email.lower().strip(),
            full_name=payload.full_name.strip(),
            hashed_password=get_password_hash(payload.password),
            currency=payload.currency or "INR",
            email_verified=True,
            two_factor_enabled=False,
        )
        db.add(user)

        # Create default preferences
        preferences = UserPreferences(
            id=str(uuid.uuid4()),
            user_id=user.id,
            currency=user.currency,
        )
        db.add(preferences)

        db.commit()
        db.refresh(user)

        access_token = create_access_token(user.id)
        refresh_token = create_refresh_token(user.id)

        return AuthResponse(
            user=UserOut.model_validate(user),
            tokens=AuthTokens(
                access_token=access_token,
                token_type="bearer",
                refresh_token=refresh_token,
            ),
            access_token=access_token,
            token_type="bearer",
        )

    @staticmethod
    def login_user(db: Session, payload: LoginRequest) -> AuthResponse:
        user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
        if not user or not verify_password(payload.password, user.hashed_password):
            raise UnauthorizedException("Invalid email address or password")

        access_token = create_access_token(user.id)
        refresh_token = create_refresh_token(user.id)

        # Register or update session
        session = UserSession(
            id=str(uuid.uuid4()),
            user_id=user.id,
            device_name="Web Browser",
            browser="Chrome",
            ip_address="127.0.0.1",
            is_current=True,
            last_active=datetime.now(timezone.utc),
        )
        db.add(session)
        db.commit()

        return AuthResponse(
            user=UserOut.model_validate(user),
            tokens=AuthTokens(
                access_token=access_token,
                token_type="bearer",
                refresh_token=refresh_token,
            ),
            access_token=access_token,
            token_type="bearer",
        )

    @staticmethod
    def forgot_password(db: Session, payload: ForgotPasswordRequest) -> dict:
        user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
        if user:
            reset_token = PasswordResetToken(
                id=str(uuid.uuid4()),
                user_id=user.id,
                token=str(uuid.uuid4()),
                expires_at=datetime.now(timezone.utc) + timedelta(hours=2),
                used=False,
            )
            db.add(reset_token)
            db.commit()
            # Note: Production email dispatch integration would send reset_token.token
        return {"message": "If an account matches that email address, password recovery instructions have been dispatched."}

    @staticmethod
    def reset_password(db: Session, payload: ResetPasswordRequest) -> dict:
        if payload.password != payload.password_confirm:
            raise BadRequestException("Passwords do not match")

        record = db.query(PasswordResetToken).filter(
            PasswordResetToken.token == payload.token,
            PasswordResetToken.used == False,
        ).first()

        if not record or record.expires_at < datetime.now(timezone.utc):
            raise BadRequestException("Password reset link is invalid or has expired")

        user = db.query(User).filter(User.id == record.user_id).first()
        if not user:
            raise NotFoundException("Associated user account not found")

        user.hashed_password = get_password_hash(payload.password)
        record.used = True
        db.commit()

        return {"message": "Password reset successfully. You can now log in with your new credentials."}
