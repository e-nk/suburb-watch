"""Assemble everything the timeline screen needs for one suburb. All maths lives in core."""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from suburbwatch_core import analysis
from suburbwatch_core import series as core_series
from suburbwatch_core import timeline as tl
from suburbwatch_core.config import get_settings

from .models import EconomicSeries, Snapshot, Suburb, SuburbSeries


class TimelineUnavailable(Exception):
    """A series the timeline needs has not been fetched yet."""


@dataclass
class Inputs:
    price: pd.Series  # month-end
    rent: pd.Series | None  # month-end, may be missing
    as_of: pd.Timestamp  # last raw price observation
    cash: pd.Series
    cpi: pd.Series


def load_inputs(suburb: Suburb, property_type: str) -> Inputs:
    rows = {s.metric: s for s in SuburbSeries.objects.filter(suburb=suburb)}
    econ = {e.key: e for e in EconomicSeries.objects.all()}
    missing = [m for m in ("price",) if m not in rows] + [
        k for k in ("cash_rate", "cpi") if k not in econ
    ]
    if missing:
        raise TimelineUnavailable(f"not fetched yet: {', '.join(missing)}")

    prices = core_series.parse_property_series(rows["price"].data, "price")
    if property_type not in prices:
        raise TimelineUnavailable(f"no {property_type} prices for {suburb.name}")
    raw_price = prices[property_type]
    rent = None
    if "rent" in rows:
        rents = core_series.parse_property_series(rows["rent"].data, "rent")
        if property_type in rents:
            rent = core_series.to_month_end(rents[property_type])
    return Inputs(
        price=core_series.to_month_end(raw_price),
        rent=rent,
        as_of=raw_price.index[-1],
        cash=core_series.parse_cash_rate_decisions(econ["cash_rate"].data),
        cpi=core_series.parse_cpi(econ["cpi"].data),
    )


def _points(s: pd.Series, digits: int = 0) -> list[dict]:
    return [{"date": t.date(), "value": round(float(v), digits)} for t, v in s.items()]


def build_timeline(suburb: Suburb, property_type: str, bought: pd.Timestamp | None) -> dict:
    settings = get_settings()
    x = load_inputs(suburb, property_type)
    first = x.price.index[0]
    if bought is not None and bought < pd.Timestamp(first.year, first.month, 1):
        raise ValueError(f"bought must be {first:%Y-%m} or later; the series starts there")
    real = tl.deflate(x.price, x.cpi)
    years = tl.years_between(x.price.index[0], x.as_of)
    nominal_ret = tl.calendar_year_returns_pct(x.price)
    real_ret = tl.calendar_year_returns_pct(real)

    gross_yield = None
    yield_series: list[dict] = []
    if x.rent is not None:
        ys = tl.smoothed_gross_yield_pct(x.rent, x.price)
        if not ys.empty:
            gross_yield = round(float(ys.iloc[-1]), 2)
            yield_series = _points(ys, 2)
    cash_now = core_series.cash_rate_on(x.cash, x.as_of)

    snap = Snapshot.objects.filter(suburb=suburb).order_by("-week").first()
    forecast = None
    if snap is not None:
        lo, mid, hi = (getattr(snap, f"{property_type}_growth_{k}") for k in ("low", "mid", "high"))
        if None not in (lo, mid, hi):
            forecast = {"low_pct": lo, "mid_pct": mid, "high_pct": hi, "week": snap.week}

    return {
        "suburb": suburb.name,
        "property_type": property_type,
        "as_of": x.as_of.date(),
        "real_dollars_of": x.cpi.index[-1].date(),
        "nominal": _points(x.price),
        "real": _points(real),
        "gross_yield": yield_series,
        "cash_rate": _points(x.cash[x.cash.index >= x.price.index[0] - pd.DateOffset(years=1)], 2),
        "growth": {
            "years": round(years, 1),
            "multiple": round(float(x.price.iloc[-1] / x.price.iloc[0]), 2),
            "multiple_real": round(float(real.iloc[-1] / real.iloc[0]), 2),
            "cagr_nominal_pct": round(tl.cagr_pct(x.price.iloc[0], x.price.iloc[-1], years), 2),
            "cagr_real_pct": round(tl.cagr_pct(real.iloc[0], real.iloc[-1], years), 2),
        },
        "drawdown_nominal": tl.drawdown(x.price).as_dict(),
        "drawdown_real": tl.drawdown(real).as_dict(),
        "calendar_returns": [
            {"year": t.year, "nominal_pct": float(nominal_ret[t]), "real_pct": float(real_ret[t])}
            for t in nominal_ret.index
        ],
        "holding": {
            "gross_yield_pct": gross_yield,
            "cash_rate_pct": cash_now,
            "mortgage_rate_pct": round(cash_now + settings.lender_margin_pp, 2),
            "lender_margin_pp": settings.lender_margin_pp,
            "income_needed_annual": round(
                analysis.required_household_income(
                    float(x.price.iloc[-1]), cash_now, settings.lender_margin_pp
                )
            ),
            "carry_pct": (
                tl.carry_pct(gross_yield, cash_now, settings.lender_margin_pp)
                if gross_yield is not None
                else None
            ),
        },
        "forecast": forecast,
        "capsule": (
            tl.time_capsule(x.price, x.cpi, x.cash, bought, x.as_of).as_dict()
            if bought is not None
            else None
        ),
    }
