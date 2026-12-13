from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"

    RAZORPAY_KEY_ID: str
    RAZORPAY_KEY_SECRET: str
    DATABASE_URL: str
    WEBHOOK_SECRET: str

    JWT_SECRET: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_DAYS: int = 7

    ALLOWED_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001"

    OPENAI_API_KEY: str | None = None
    GEMINI_API_KEY: str | None = None
    REDIS_URL: str | None = None

    RATE_LIMIT_LOGIN_MAX_ATTEMPTS: int = 10
    RATE_LIMIT_LOGIN_WINDOW_SECONDS: int = 60

    WEBHOOK_PROCESSING_TIMEOUT_SECONDS: int = 300
    DEFAULT_WEBHOOK_USER_ID: int | None = None

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore"
    )

    @field_validator("JWT_SECRET")
    @classmethod
    def validate_jwt_secret(cls, v: str) -> str:
        secret = (v or "").strip()
        if not secret or secret.startswith("CHANGE_ME") or secret == "razorrecover_jwt_secret_key_production_secure_2026":
            raise ValueError("JWT_SECRET must be set to a strong non-default secret in the environment.")
        if len(secret) < 16:
            raise ValueError("JWT_SECRET must be at least 16 characters long.")
        return secret

    @model_validator(mode="after")
    def validate_production_webhook_isolation(self) -> "Settings":
        if (self.ENVIRONMENT or "").strip().lower() == "production" and self.DEFAULT_WEBHOOK_USER_ID is not None:
            raise ValueError(
                "DEFAULT_WEBHOOK_USER_ID must not be set in production; map webhooks via razorpay_account_id or notes.merchant_user_id."
            )
        return self

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]
        if "*" in origins:
            raise ValueError("Wildcard '*' is not permitted in ALLOWED_ORIGINS when credentials are enabled.")
        return origins


settings = Settings()