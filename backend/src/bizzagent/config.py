"""Runtime settings, read from BIZZAGENT_* environment variables."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BIZZAGENT_", env_file=".env", extra="ignore")

    env: str = "dev"
    frontend_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    var_dir: Path = BACKEND_DIR / "var"
    media_dir: Path = BACKEND_DIR / "var" / "media"
    database_url: str = f"sqlite:///{BACKEND_DIR / 'var' / 'bizzagent.db'}"

    @property
    def secure_cookies(self) -> bool:
        """Cookies travel over HTTPS only, except on a developer's own machine."""
        return self.env == "prod"

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.frontend_origins.split(",") if o.strip()]


settings = Settings()
