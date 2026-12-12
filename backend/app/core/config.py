from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or defaults."""

    DATABASE_URL: str = "sqlite:///./zoom.db"
    CORS_ORIGINS: str = "http://localhost:3000"
    AUTO_END_GRACE_SECONDS: int = 45
    LIVEKIT_URL: str = ""
    LIVEKIT_API_KEY: str = ""
    LIVEKIT_API_SECRET: str = ""
    AUTH_SECRET: str = "local-development-signing-key-change-before-deployment"
    PRODUCTION: bool = False

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    def validate_auth_config(self) -> None:
        if len(self.AUTH_SECRET) < 32:
            raise RuntimeError("AUTH_SECRET must contain at least 32 characters")
        if self.PRODUCTION and self.AUTH_SECRET == "local-development-signing-key-change-before-deployment":
            raise RuntimeError("Production requires a private AUTH_SECRET")


settings = Settings()
