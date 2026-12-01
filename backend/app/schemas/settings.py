from datetime import datetime
from typing import Optional
from pydantic import ConfigDict, BaseModel


class EmailNotificationSettings(BaseModel):
    due_dates: bool = True
    budget_alerts: bool = True
    monthly_summary: bool = True
    product_updates: bool = False


class PushNotificationSettings(BaseModel):
    due_dates: bool = True
    budget_alerts: bool = True
    ledger_entries: bool = True


class PrivacySettings(BaseModel):
    share_anonymous_insights: bool = False
    enable_ai_statement_parsing: bool = True


class UserPreferencesOut(BaseModel):
    currency: str = "INR"
    date_format: str = "DD/MM/YYYY"
    language: str = "English (US)"
    theme: str = "light"
    email_notifications: EmailNotificationSettings = EmailNotificationSettings()
    push_notifications: PushNotificationSettings = PushNotificationSettings()
    privacy: PrivacySettings = PrivacySettings()


class UserPreferencesUpdate(BaseModel):
    currency: Optional[str] = None
    date_format: Optional[str] = None
    language: Optional[str] = None
    theme: Optional[str] = None
    email_notifications: Optional[EmailNotificationSettings] = None
    push_notifications: Optional[PushNotificationSettings] = None
    privacy: Optional[PrivacySettings] = None


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    phone_number: Optional[str] = None
    avatar_url: Optional[str] = None


class UserSessionOut(BaseModel):
    id: str
    device_name: str
    browser: str
    ip_address: str
    last_active: datetime
    is_current: bool

    model_config = ConfigDict(from_attributes=True)

