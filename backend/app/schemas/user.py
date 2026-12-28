import uuid
from typing import Annotated
from zoneinfo import available_timezones

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Password = Annotated[str, StringConstraints(min_length=8, max_length=128)]


class RegisterIn(BaseModel):
    name: Name
    email: EmailStr
    password: Password
    code: str = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: EmailStr
    name: str
    bio: str
    timezone: str
    daily_target_minutes: int
    avatar_version: int


class AuthOut(BaseModel):
    access_token: str
    user: UserOut


class ProfileIn(BaseModel):
    name: Name
    bio: str = Field(default="", max_length=280)
    timezone: str
    daily_target_minutes: int = Field(ge=15, le=960)

    @field_validator("timezone")
    @classmethod
    def known_timezone(cls, value: str) -> str:
        if value not in available_timezones():
            raise ValueError("Unknown timezone")
        return value


class PasswordIn(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: Password
