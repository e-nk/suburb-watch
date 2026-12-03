"""Parsers from raw Microburbs payloads into typed values, in the units we use everywhere.

Verified against live sandbox responses (Dec 2026). Units are the trap:
- /forecast/sale returns growth as FRACTIONS (0.0683 = 6.83%). Converted to percent here.
- /economics/cash-rate returns cash_rate_target in PERCENT (4.35). Kept as is.
- /market/median-sale-price returns dollars under "house" and "unit".
- /demographics/income returns median household income in AUD PER YEAR. Converted to weekly.
Every value leaves this module in percent or dollars. Nothing downstream converts units.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import BaseModel, model_validator


def fraction_to_pct(x: float) -> float:
    """0.0683 -> 6.83. Rounded to 4 dp to remove float noise (6.830000000000001)."""
    return round(x * 100, 4)


# ---------- forecast ----------
class ForecastBand(BaseModel):
    """An annualised growth forecast with its uncertainty band, in percent."""

    low: float
    mid: float
    high: float
    confidence_level: str | None = None

    @model_validator(mode="after")
    def ordered(self) -> ForecastBand:
        if not (self.low <= self.mid <= self.high):
            raise ValueError(f"forecast band out of order: {self.low}, {self.mid}, {self.high}")
        return self

    @property
    def width(self) -> float:
        return self.high - self.low


class SuburbForecast(BaseModel):
    house: ForecastBand | None = None
    unit: ForecastBand | None = None
    as_of: date | None = None


def _band(node: Any) -> ForecastBand | None:
    if not isinstance(node, dict):
        return None
    try:
        low, mid, high = node["low"], node["most_likely"], node["high"]
    except KeyError:
        return None
    return ForecastBand(
        low=fraction_to_pct(low),
        mid=fraction_to_pct(mid),
        high=fraction_to_pct(high),
        confidence_level=node.get("confidence_level"),
    )


def parse_forecast(data: Any) -> SuburbForecast:
    if not isinstance(data, dict):
        return SuburbForecast()
    return SuburbForecast(
        house=_band(data.get("house")),
        unit=_band(data.get("unit")),
        as_of=data.get("as_of"),
    )


# ---------- median prices ----------
class MedianPrices(BaseModel):
    """Median sale prices in dollars."""

    house: float | None = None
    unit: float | None = None
    as_of: date | None = None


def parse_median_prices(data: Any) -> MedianPrices:
    if not isinstance(data, dict):
        return MedianPrices()
    return MedianPrices(house=data.get("house"), unit=data.get("unit"), as_of=data.get("as_of"))


# ---------- cash rate ----------
class CashRate(BaseModel):
    """RBA cash rate target, already in percent."""

    target_pct: float
    effective_date: date | None = None
    last_action: str | None = None
    last_change_bps: int | None = None


def parse_cash_rate(data: Any) -> CashRate | None:
    if not isinstance(data, dict) or "cash_rate_target" not in data:
        return None
    return CashRate(
        target_pct=data["cash_rate_target"],
        effective_date=data.get("effective_date"),
        last_action=data.get("last_action"),
        last_change_bps=data.get("last_change_bps"),
    )


# ---------- household income ----------
class HouseholdIncome(BaseModel):
    """Suburb median household income, plus the share of households in each bracket."""

    median_annual: float
    brackets: dict[str, float]

    @property
    def median_weekly(self) -> float:
        return round(self.median_annual / 52, 2)


def parse_household_income(data: Any) -> HouseholdIncome | None:
    """One row per income bracket; median_income repeats on every row and must agree."""
    if not isinstance(data, list):
        return None
    rows = [
        r
        for r in data
        if isinstance(r, dict) and r.get("age_bracket") is None and r.get("gender") is None
    ]
    if not rows:
        return None

    medians = {r.get("median_income") for r in rows}
    if len(medians) != 1 or None in medians:
        raise ValueError(f"inconsistent median_income across brackets: {medians}")

    brackets = {r["income_bracket"]: float(r["proportion"]) for r in rows}
    total = sum(brackets.values())
    if abs(total - 1) > 0.01:
        raise ValueError(f"income bracket shares sum to {total:.4f}, expected about 1")

    return HouseholdIncome(median_annual=float(medians.pop()), brackets=brackets)
