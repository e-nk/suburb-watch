"""Runtime settings, read from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Settings:
    microburbs_api_key: str = field(
        default_factory=lambda: os.environ.get("MICROBURBS_API_KEY", "test")
    )
    microburbs_base_url: str = field(
        default_factory=lambda: os.environ.get(
            "MICROBURBS_BASE_URL", "https://api.microburbs.com.au"
        )
    )
    anthropic_api_key: str | None = field(
        default_factory=lambda: os.environ.get("ANTHROPIC_API_KEY") or None
    )
    anthropic_model: str = field(
        default_factory=lambda: os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-5-5")
    )
    # Assumption, stated openly: a typical owner-occupier variable rate sits roughly
    # this many percentage points above the RBA cash rate. Tune it; don't hide it.
    lender_margin_pp: float = field(
        default_factory=lambda: float(os.environ.get("LENDER_MARGIN_PP", "2.5"))
    )

    @property
    def is_sandbox(self) -> bool:
        return self.microburbs_api_key == "test"


def get_settings() -> Settings:
    return Settings()
