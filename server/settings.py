"""Typed settings for the FinScrape backend (pydantic-settings).

One typed object, imported everywhere — no scattered os.getenv. Reads from the
process env / .env. BYOK and Ollama keys are the SAME ones finscrape already uses
(OPENAI_BASE_URL / OPENROUTER_API_KEY), so a single .env drives both halves.
"""

from __future__ import annotations

from functools import lru_cache

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Repository-published value, present verbatim in .env.example and as the docker-compose
# fallback; startup warns during any deployment that leaves FINSCRAPE_API_KEY unset.
DEFAULT_API_KEY = "local-dev-key"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", extra="ignore", case_sensitive=False
    )

    # --- Database ---
    # asyncpg DSN. Compose injects this; default points at the compose service.
    database_url: str = Field(
        default="postgresql://worldfin:worldfin@localhost:5432/worldfin",
        validation_alias="WORLDFIN_DATABASE_URL",
    )
    db_pool_min: int = Field(default=2, validation_alias="WORLDFIN_DB_POOL_MIN")
    db_pool_max: int = Field(default=10, validation_alias="WORLDFIN_DB_POOL_MAX")
    run_migrations_on_startup: bool = Field(
        default=True, validation_alias="WORLDFIN_RUN_MIGRATIONS"
    )

    # "production" turns the warnings below into refusals to start.
    env: str = Field(default="development", validation_alias="WORLDFIN_ENV")

    # --- Ingest auth (every mutating route: POST /api/events and the alert routes) ---
    api_key: str = Field(default=DEFAULT_API_KEY, validation_alias="FINSCRAPE_API_KEY")
    # The old key is accepted only during a rotation window, so callers can switch
    # without a 401 gap. Clear it after the last caller has moved (docs/KEY-ROTATION.md).
    api_key_previous: str = Field(
        default="", validation_alias="FINSCRAPE_API_KEY_PREVIOUS"
    )

    # --- LLM (shared with finscrape: BYOK or local Ollama) ---
    # Master switch for model calls, off unless asked for (finscrape.settings.ai_enabled).
    ai_enabled: bool = Field(default=False, validation_alias="FINSCRAPE_AI_ENABLED")
    openai_base_url: str = Field(default="", validation_alias="OPENAI_BASE_URL")
    # Bearer token for that base URL. Local Ollama ignores it, but any hosted
    # OpenAI-compatible endpoint (LiteLLM, vLLM behind auth, a proxy) rejects the
    # request without it — finscrape.analysis.ai_client has always read this.
    openai_api_key: str = Field(default="", validation_alias="OPENAI_API_KEY")
    openrouter_api_key: str = Field(default="", validation_alias="OPENROUTER_API_KEY")
    ai_model: str = Field(default="auto", validation_alias="FINSCRAPE_MODEL")
    # Comma-separated, tried in order when ai_model fails; same variable ingest reads.
    ai_model_fallback: str = Field(
        default="", validation_alias="FINSCRAPE_MODEL_FALLBACK"
    )
    # When every model above fails, /api/ai/analyze dispatches the `analyze` workflow in
    # this repo with a token allowed to run Actions. Unset leaves the heuristic answer.
    analyze_dispatch_repo: str = Field(
        default="", validation_alias="ANALYZE_DISPATCH_REPO"
    )
    analyze_dispatch_token: str = Field(
        default="", validation_alias="ANALYZE_DISPATCH_TOKEN"
    )
    analyze_dispatch_ref: str = Field(
        default="master", validation_alias="ANALYZE_DISPATCH_REF"
    )
    analyze_dispatch_per_hour: int = Field(
        default=20, validation_alias="ANALYZE_DISPATCH_PER_HOUR"
    )

    @field_validator("ai_enabled", mode="before")
    @classmethod
    def _blank_is_off(cls, value: object) -> object:
        """An unset GitHub Actions variable arrives as an empty string."""
        return False if value == "" else value

    # --- Optional infra ---
    redis_url: str = Field(default="", validation_alias="WORLDFIN_REDIS_URL")
    # Telegram bot token for outbound alerts + the inbound webhook (Phase 13).
    telegram_bot_token: str = Field(default="", validation_alias="TELEGRAM_BOT_TOKEN")
    # Shared secret echoed by Telegram in X-Telegram-Bot-Api-Secret-Token. The webhook
    # URL is public and its body is attacker-controllable, so commands are only acted
    # on when this is set and matches — register it with setWebhook(secret_token=...).
    telegram_webhook_secret: str = Field(
        default="", validation_alias="TELEGRAM_WEBHOOK_SECRET"
    )
    # Old webhook secret accepted only while Telegram rolls setWebhook over.
    telegram_webhook_secret_previous: str = Field(
        default="", validation_alias="TELEGRAM_WEBHOOK_SECRET_PREVIOUS"
    )

    # --- Feature flags (default off; flip on as phases land) ---
    enable_council: bool = Field(
        default=False, validation_alias="WORLDFIN_ENABLE_COUNCIL"
    )
    enable_correlation: bool = Field(
        default=True, validation_alias="WORLDFIN_ENABLE_CORRELATION"
    )

    # --- Worker (Phase 3) ---
    worker_interval_minutes: int = Field(
        default=15, validation_alias="WORLDFIN_WORKER_INTERVAL_MIN"
    )
    # GDELT publishes its events export every 15 minutes; its own knob stays so a
    # deployment can slow it independently of the feeds.
    gdelt_interval_minutes: int = Field(
        default=15, validation_alias="WORLDFIN_GDELT_INTERVAL_MIN"
    )
    worker_max_articles: int = Field(
        default=20, validation_alias="WORLDFIN_WORKER_MAX_ARTICLES"
    )
    # Days kept in correlations / scrape_runs / ai_analysis_cache; 0 keeps forever.
    retention_days: int = Field(default=90, validation_alias="WORLDFIN_RETENTION_DAYS")
    # Events and their scored outcomes older than this are deleted, so the free database
    # cannot fill up; the accuracy record is a rolling window. 0 keeps events forever.
    event_retention_days: int = Field(
        default=365, validation_alias="WORLDFIN_EVENT_RETENTION_DAYS"
    )
    # Over this size the sweep drops the oldest events until it fits again, so ingest never
    # stops on a full database (the free cap is 500 MB); 0 turns it off.
    db_max_mb: float = Field(default=400, validation_alias="WORLDFIN_DB_MAX_MB")
    # Production ingests once a day (INGEST_EVERY_HOURS=24), so a source is stale only
    # after a missed run plus an hour of slack; scripts/check_prod.py alerts sooner.
    source_stale_after_minutes: int = Field(
        default=25 * 60, validation_alias="WORLDFIN_SOURCE_STALE_MIN"
    )
    # Build the scenario cache at boot so the first caller doesn't pay the full
    # Ollama embedding pass. Off in tests, which have neither Ollama nor a DB.
    warm_scenarios_on_startup: bool = Field(
        default=True, validation_alias="WORLDFIN_WARM_SCENARIOS"
    )

    # --- Server ---
    host: str = Field(default="0.0.0.0", validation_alias="WORLDFIN_HOST")
    # PaaS hosts (Render/Koyeb/Fly) inject $PORT — bind whatever they assign.
    port: int = Field(
        default=8010, validation_alias=AliasChoices("WORLDFIN_PORT", "PORT")
    )
    cors_origins: str = Field(default="*", validation_alias="WORLDFIN_CORS_ORIGINS")
    # Replica count the process is part of (gunicorn/granian read WEB_CONCURRENCY). The
    # rate limiter is process-local unless Redis is configured, so >1 without Redis is
    # refused at startup in production rather than silently multiplying the ceiling.
    web_concurrency: int = Field(default=1, validation_alias="WEB_CONCURRENCY")

    # --- Hardening (Phase 8) ---
    # Per-IP sliding-window rate limit. 0 disables (handy in tests).
    rate_limit_per_min: int = Field(
        default=120, validation_alias="WORLDFIN_RATE_LIMIT_PER_MIN"
    )
    # Add HSTS only when the API is served over TLS (off by default; nginx/dev is http).
    enable_hsts: bool = Field(default=False, validation_alias="WORLDFIN_ENABLE_HSTS")
    # Emit weak ETags + honor If-None-Match (304) on GET JSON. On by default.
    enable_etag: bool = Field(default=True, validation_alias="WORLDFIN_ENABLE_ETAG")
    # Ceiling on any upstream panel call (market quotes, candles, reactions). The panel
    # answers empty rather than holding the request open on a dead host: yfinance has no
    # idea how long a dashboard view is allowed to take.
    upstream_timeout_s: float = Field(
        default=8.0, gt=0, le=60, validation_alias="WORLDFIN_UPSTREAM_TIMEOUT_S"
    )

    # --- Observability (Phase 9) ---
    # Emit one-line JSON logs instead of the human format (set on in containers so
    # Alloy/Loki get structured records). Off by default for readable local dev.
    log_json: bool = Field(default=False, validation_alias="WORLDFIN_LOG_JSON")
    log_level: str = Field(default="INFO", validation_alias="WORLDFIN_LOG_LEVEL")
    # Port the worker exposes its Prometheus /metrics on (the API serves /metrics on
    # its own HTTP port). 0 disables the worker metrics server.
    metrics_port: int = Field(default=9100, validation_alias="WORLDFIN_METRICS_PORT")

    @property
    def ingest_interval_minutes(self) -> int:
        """The ingest cadence the dashboard quotes.

        Production has no looping worker: the daily ingest Action does the work, so the
        loop's default would call every healthy day stale. An explicit value still wins.
        """
        explicit = "worker_interval_minutes" in self.model_fields_set
        if self.env.lower() == "production" and not explicit:
            return 24 * 60
        return self.worker_interval_minutes

    @property
    def uses_default_api_key(self) -> bool:
        """True while the mutating routes still accept the published default key."""
        return self.api_key == DEFAULT_API_KEY

    def production_problems(self) -> list[str]:
        """Settings the API refuses to start with under WORLDFIN_ENV=production."""
        if self.env.lower() != "production":
            return []
        problems = []
        if self.uses_default_api_key:
            problems.append("FINSCRAPE_API_KEY is the published default")
        if not self.cors_origins or "*" in self.cors_origins:
            problems.append("WORLDFIN_CORS_ORIGINS must list the dashboard origin(s)")
        if self.web_concurrency > 1 and not self.redis_enabled:
            problems.append(
                f"WEB_CONCURRENCY is {self.web_concurrency} but WORLDFIN_REDIS_URL is "
                "unset, so each replica would keep its own rate-limit window"
            )
        return problems

    @property
    def llm_model_unset(self) -> bool:
        """True when an OpenAI-compatible backend is configured but no model is named.

        "auto" is a placeholder, not a model id — no backend resolves it, so every call
        404s and `analyze_event` quietly returns its heuristic instead. Set
        FINSCRAPE_MODEL to a real id from the backend's /models list.
        """
        return (
            self.ai_enabled
            and bool(self.openai_base_url)
            and self.ai_model in ("", "auto")
        )

    @property
    def has_llm(self) -> bool:
        """True if AI is on and a backend is configured (Ollama proxy or OpenRouter BYOK)."""
        return self.ai_enabled and bool(self.openai_base_url or self.openrouter_api_key)

    @property
    def redis_enabled(self) -> bool:
        return bool(self.redis_url)


@lru_cache
def get_settings() -> Settings:
    """Cached singleton. Tests can clear with get_settings.cache_clear()."""
    return Settings()
