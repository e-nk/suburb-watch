"""Parsers from raw Microburbs payloads into typed values, in the units we use everywhere.

Verified against live sandbox responses (Dec 2026). Units are the trap:
- /forecast/sale returns growth as FRACTIONS (0.0683 = 6.83%). Converted to percent here.
- /economics/cash-rate returns cash_rate_target in PERCENT (4.35). Kept as is.
- /market/median-sale-price returns dollars under "house" and "unit".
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


# ---------- temporary ----------
def first_number(data: Any, keys: tuple[str, ...]) -> float | None:
    """TEMPORARY: only used for household income until the demographics endpoint is wired.

    Exact key match, searched depth first.
    """
    if isinstance(data, dict):
        for k in keys:
            if isinstance(data.get(k), int | float):
                return float(data[k])
        for v in data.values():
            hit = first_number(v, keys)
            if hit is not None:
                return hit
    elif isinstance(data, list):
        for item in data:
            hit = first_number(item, keys)
            if hit is not None:
                return hit
    return None
