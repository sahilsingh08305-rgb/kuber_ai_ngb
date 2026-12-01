from typing import List
from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.settings import (
    UserPreferencesOut,
    ProfileUpdate,
    UserSessionOut
)
from app.services.settings_service import SettingsService

router = APIRouter()


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


@router.get("/preferences", response_model=UserPreferencesOut)
def get_preferences(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return SettingsService.get_user_preferences(db, current_user.id)


@router.patch("/preferences", response_model=UserPreferencesOut)
def update_preferences(
    payload: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return SettingsService.update_user_preferences(db, current_user.id, payload)


@router.patch("/profile")
def update_profile(
    payload: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    user = SettingsService.update_profile(db, current_user.id, payload)
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "phone_number": user.phone_number,
        "avatar_url": user.avatar_url,
    }


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    SettingsService.change_password(
        db,
        current_user.id,
        payload.current_password,
        payload.new_password
    )
    return {"success": True, "message": "Password changed successfully"}


@router.get("/sessions", response_model=List[UserSessionOut])
def get_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return SettingsService.get_active_sessions(db, current_user.id)


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    SettingsService.revoke_session(db, session_id, current_user.id)
    return {"success": True}


@router.get("/export")
def export_user_data(
    format: str = Query("json", pattern="^(json|csv|pdf)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    data_bytes, media_type, filename = SettingsService.export_data(db, current_user.id, format)
    return Response(
        content=data_bytes,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )
