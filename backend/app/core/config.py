from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    secret_key: str = Field(min_length=32)
    access_token_minutes: int = 15
    refresh_token_days: int = 14
    cookie_secure: bool = True
    cors_origins: str = "http://localhost:5173"
    # If set, people need this code to create an account.
    registration_code: str = ""
    # Where uploaded files are kept, relative to the backend folder.
    upload_dir: str = "uploads"

    @field_validator("database_url")
    @classmethod
    def use_psycopg(cls, value: str) -> str:
        # Hosts usually give postgres:// URLs; SQLAlchemy needs the driver name.
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()