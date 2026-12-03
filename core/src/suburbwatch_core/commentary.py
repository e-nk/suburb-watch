"""LLM-written weekly commentary, grounded in supplied facts and fact-checked after.

Flow: facts -> prompt -> Claude (structured JSON) -> numeric fact-check -> draft.
Without an Anthropic key, a deterministic template writes the draft, so the pipeline
and the demo still run end to end.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass

from . import factcheck
from .config import Settings, get_settings

SYSTEM_PROMPT = """You write short weekly property-market notes for Australian home buyers \
and investors.

Rules:
- Use ONLY the numbers in the FACTS block. Never invent, round differently, or compute \
new numbers.
- Present a forecast as a range (low to high) with the most likely value, never as a \
certainty.
- Plain English. No hype, no advice to buy or sell, no emojis.
- Headline: at most 10 words. Body: 2 to 4 sentences.
Return JSON only: {"headline": "...", "body": "..."}"""


@dataclass
class Commentary:
    headline: str
    body: str
    model: str
    factcheck: factcheck.FactCheckResult

    @property
    def text(self) -> str:
        return f"{self.headline}\n{self.body}"


def build_user_prompt(suburb: str, facts: Mapping[str, float]) -> str:
    lines = "\n".join(f"- {k}: {v}" for k, v in sorted(facts.items()))
    return f"SUBURB: {suburb}\nFACTS:\n{lines}\n\nWrite this week's note."


def template_commentary(suburb: str, facts: Mapping[str, float]) -> tuple[str, str]:
    """Deterministic fallback. Uses only supplied facts, so it always passes the check."""
    parts: list[str] = []
    if {"house_growth_low_pct", "house_growth_mid_pct", "house_growth_high_pct"} <= facts.keys():
        parts.append(
            f"Houses in {suburb} are forecast to grow {facts['house_growth_mid_pct']}% "
            f"a year, within a range of {facts['house_growth_low_pct']}% to "
            f"{facts['house_growth_high_pct']}%."
        )
    if "cash_rate_pct" in facts:
        parts.append(f"The cash rate sits at {facts['cash_rate_pct']}%.")
    if "affordability_pct" in facts:
        parts.append(
            f"Repayments on a typical house take {facts['affordability_pct']}% of the "
            "median household income."
        )
    if "required_income_annual" in facts:
        parts.append(
            f"To keep repayments at {facts['stress_threshold_pct']:.0f}% of income, a household "
            f"would need about ${facts['required_income_annual']:,.0f} a year."
        )
    if not parts:
        parts.append(f"No new market data for {suburb} this week.")
    return f"{suburb} this week", " ".join(parts)


def generate(
    suburb: str,
    facts: Mapping[str, float],
    settings: Settings | None = None,
    anthropic_client=None,
) -> Commentary:
    settings = settings or get_settings()
    if anthropic_client is None and settings.anthropic_api_key:
        import anthropic

        anthropic_client = anthropic.Anthropic(api_key=settings.anthropic_api_key)

    if anthropic_client is None:
        headline, body = template_commentary(suburb, facts)
        model = "template"
    else:
        msg = anthropic_client.messages.create(
            model=settings.anthropic_model,
            max_tokens=400,
            system=SYSTEM_PROMPT,
            messages=[{"role": "user", "content": build_user_prompt(suburb, facts)}],
        )
        payload = _parse_json(msg.content[0].text)
        headline, body = payload["headline"].strip(), payload["body"].strip()
        model = settings.anthropic_model

    result = factcheck.check(f"{headline}\n{body}", facts)
    return Commentary(headline=headline, body=body, model=model, factcheck=result)


def _parse_json(text: str) -> dict:
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        text = text[text.find("{") :]
    start, end = text.find("{"), text.rfind("}")
    data = json.loads(text[start : end + 1])
    if not {"headline", "body"} <= data.keys():
        raise ValueError("model output missing headline/body")
    return data
