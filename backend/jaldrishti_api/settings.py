"""Configuration, read from environment variables (or backend/.env in development).

Nothing secret has a default. The service refuses to start without a database
URL and a signing secret, and refuses unsafe settings in production.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"

    database_url: str
    test_database_url: str | None = None

    jwt_secret: str = Field(min_length=32)
    jwt_algorithm: Literal["HS256", "HS384", "HS512"] = "HS256"
    access_token_minutes: int = Field(20, ge=5, le=120)
    refresh_token_days: int = Field(14, ge=1, le=90)

    cors_origins: str = "http://localhost:5173,http://localhost:5180"
    cookie_secure: bool = False

    rate_limit_enabled: bool = True
    rate_limit_default: str = "240/minute"
    #: Login, registration and password change: the routes someone could use to guess a password.
    rate_limit_auth: str = "10/minute"
    #: After this many failed sign-ins for one email within the window, further attempts are refused
    #: until the window has passed, whichever address they come from.
    login_max_failures: int = Field(8, ge=3, le=50)
    login_failure_window_minutes: int = Field(15, ge=1, le=1440)
    #: Session refresh. Needs the unguessable refresh cookie and happens on every page load, so it is more generous.
    rate_limit_refresh: str = "60/minute"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @model_validator(mode="after")
    def _refuse_unsafe_production(self) -> Settings:
        if "*" in self.cors_origin_list:
            raise ValueError("CORS_ORIGINS must list exact origins; a wildcard is not allowed.")
        if self.is_production:
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in production.")
            if any(origin.startswith("http://") for origin in self.cors_origin_list):
                raise ValueError("CORS_ORIGINS must use https in production.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
