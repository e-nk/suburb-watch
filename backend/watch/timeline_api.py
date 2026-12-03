"""GET /api/suburbs/{name}/timeline: history, real terms, drawdowns, yield, carry, capsule."""

from datetime import date
from typing import Literal

import pandas as pd
from django.shortcuts import get_object_or_404
from ninja import Router, Schema
from ninja.errors import HttpError

from .models import Suburb
from .timeline_service import TimelineUnavailable, build_timeline

router = Router(tags=["timeline"])


class Point(Schema):
    date: date
    value: float


class Growth(Schema):
    years: float
    multiple: float
    multiple_real: float
    cagr_nominal_pct: float
    cagr_real_pct: float


class DrawdownOut(Schema):
    max_drawdown_pct: float
    peak_date: date
    peak_value: float
    trough_date: date
    trough_value: float
    recovered_date: date | None
    current_drawdown_pct: float
    high_date: date
    high_value: float


class YearReturn(Schema):
    year: int
    nominal_pct: float
    real_pct: float


class Holding(Schema):
    gross_yield_pct: float | None
    cash_rate_pct: float
    mortgage_rate_pct: float
    lender_margin_pp: float
    income_needed_annual: float
    carry_pct: float | None


class Forecast(Schema):
    low_pct: float
    mid_pct: float
    high_pct: float
    week: date


class Capsule(Schema):
    bought: date
    as_of: date
    years: float
    price_paid: float
    price_paid_real: float
    value_now: float
    multiple: float
    multiple_real: float
    cagr_nominal_pct: float
    cagr_real_pct: float
    worst_fall_nominal: DrawdownOut
    worst_fall_real: DrawdownOut
    cash_rate_then_pct: float
    cash_rate_now_pct: float


class TimelineOut(Schema):
    suburb: str
    property_type: Literal["house", "unit"]
    as_of: date
    real_dollars_of: date
    nominal: list[Point]
    real: list[Point]
    gross_yield: list[Point]
    cash_rate: list[Point]
    growth: Growth
    drawdown_nominal: DrawdownOut
    drawdown_real: DrawdownOut
    calendar_returns: list[YearReturn]
    holding: Holding
    forecast: Forecast | None
    capsule: Capsule | None


@router.get("/suburbs/{name}/timeline", response=TimelineOut)
def suburb_timeline(
    request,
    name: str,
    property_type: Literal["house", "unit"] = "house",
    bought: str | None = None,
):
    """`bought` is a month, YYYY-MM. Omit it to skip the time capsule."""
    suburb = get_object_or_404(Suburb, name=name)
    when = None
    if bought:
        try:
            when = pd.Timestamp(bought + "-01")
        except ValueError as exc:
            raise HttpError(422, "bought must be YYYY-MM") from exc
    try:
        return build_timeline(suburb, property_type, when)
    except TimelineUnavailable as exc:
        raise HttpError(404, str(exc)) from exc
    except ValueError as exc:  # e.g. bought before the series starts
        raise HttpError(422, str(exc)) from exc
