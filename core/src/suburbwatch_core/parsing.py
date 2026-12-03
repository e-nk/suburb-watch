"""Tolerant parsers from raw API payloads into typed values.

The docs describe the sale forecast as house and unit growth forecasts, each with low,
most-likely and high values, but don't print exact field names. These parsers search for
those concepts rather than hard-coding one shape. After running the probe, tighten them
to the real field names and update the fixtures in core/tests/fixtures.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, model_validator

LOW_KEYS = ("low", "lower", "p10", "pessimistic")
MID_KEYS = ("most_likely", "likely", "mid", "median", "expected", "p50", "value")
HIGH_KEYS = ("high", "upper", "p90", "optimistic")


class ForecastBand(BaseModel):
    """An annualised growth forecast with its uncertainty band, in percent."""

    low: float
    mid: float
    high: float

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


def _pick(d: dict[str, Any], keys: tuple[str, ...]) -> float | None:
    lowered = {k.lower(): v for k, v in d.items()}
    for key in keys:
        for k, v in lowered.items():
            if (k == key or k.endswith("_" + key)) and isinstance(v, int | float):
                return float(v)
    return None


def _band(node: Any) -> ForecastBand | None:
    if not isinstance(node, dict):
        return None
    low, mid, high = _pick(node, LOW_KEYS), _pick(node, MID_KEYS), _pick(node, HIGH_KEYS)
    if None in (low, mid, high):
        return None
    return ForecastBand(low=low, mid=mid, high=high)


def _find(node: Any, name: str) -> Any:
    """Depth-first search for the first dict value whose key contains `name`."""
    if isinstance(node, dict):
        for k, v in node.items():
            if name in k.lower() and isinstance(v, dict):
                return v
        for v in node.values():
            found = _find(v, name)
            if found is not None:
                return found
    elif isinstance(node, list):
        for item in node:
            found = _find(item, name)
            if found is not None:
                return found
    return None


def parse_forecast(data: Any) -> SuburbForecast:
    return SuburbForecast(house=_band(_find(data, "house")), unit=_band(_find(data, "unit")))


def first_number(data: Any, keys: tuple[str, ...]) -> float | None:
    """Find the first numeric value under any of `keys`, anywhere in the payload."""
    if isinstance(data, dict):
        hit = _pick(data, keys)
        if hit is not None:
            return hit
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
