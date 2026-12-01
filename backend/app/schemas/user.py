from datetime import datetime
from typing import Optional, Annotated
from pydantic import ConfigDict, BaseModel, Field

# Zero external dependency email validator compatible with all Python 3.13 environments
EmailStr = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$")]


class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    phone_number: Optional[str] = None
    avatar_url: Optional[str] = None
    currency: str = "INR"


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: str = Field(..., min_length=2)
    currency: Optional[str] = "INR"


class UserOut(UserBase):
    id: str
    email_verified: bool = True
    two_factor_enabled: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuthTokens(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: Optional[int] = None
    refresh_token: Optional[str] = None


class AuthResponse(BaseModel):
    user: UserOut
    tokens: Optional[AuthTokens] = None
    access_token: Optional[str] = None
    token_type: Optional[str] = "bearer"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    password: str = Field(..., min_length=8)
    password_confirm: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8)


# Aliases
UserRegister = UserCreate
UserLogin = LoginRequest
