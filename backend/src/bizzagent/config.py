"""Runtime settings, read from BIZZAGENT_* environment variables."""

from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BIZZAGENT_", env_file=".env", extra="ignore")

    env: str = "dev"
    frontend_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    var_dir: Path = BACKEND_DIR / "var"
    media_dir: Path = BACKEND_DIR / "var" / "media"
    database_url: str = f"sqlite:///{BACKEND_DIR / 'var' / 'bizzagent.db'}"

    #: Base64 of 32 random bytes; wraps the keys people save. Required in prod. Elsewhere a file
    #: under ``var_dir`` is created on first use.
    vault_master_key: SecretStr | None = None
    #: Self-hosted only: lets a "compatible" model address be http or on a private network,
    #: for example Ollama on the same machine. Never turn it on for a shared service.
    allow_private_endpoints: bool = False

    #: Outgoing mail, for password links and to confirm addresses. Without a host, people are
    #: told to ask whoever runs the service (docs/ops/RUNBOOK.md, "Forgotten passwords").
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: SecretStr | None = None
    mail_from: str = ""

    @property
    def can_send_mail(self) -> bool:
        return bool(self.smtp_host and self.mail_from)

    @property
    def secure_cookies(self) -> bool:
        """Cookies travel over HTTPS only, except on a developer's own machine."""
        return self.env == "prod"

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.frontend_origins.split(",") if o.strip()]


settings = Settings()
