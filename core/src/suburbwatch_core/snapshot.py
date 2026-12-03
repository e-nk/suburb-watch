"""Collect one weekly snapshot for one suburb. Shared by the notebook and the backend."""

from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import BaseModel

from . import analysis
from .client import MicroburbsClient, MicroburbsError
from .parsing import (
    SuburbForecast,
    parse_cash_rate,
    parse_forecast,
    parse_household_income,
    parse_median_prices,
)


class SuburbSnapshot(BaseModel):
    suburb: str
    week: date
    summary: dict[str, Any] | None = None
    forecast: SuburbForecast = SuburbForecast()
    median_price_house: float | None = None
    cash_rate_pct: float | None = None
    household_income_weekly: float | None = None
    affordability_ratio: float | None = None
    required_income_annual: float | None = None
    errors: dict[str, str] = {}
    raw: dict[str, Any] = {}

    def facts(self, lender_margin_pp: float = 2.5) -> dict[str, float]:
        """The only numbers the LLM is allowed to state. Derived values included."""
        f: dict[str, float] = {}
        if self.forecast.house:
            f |= {
                "house_growth_low_pct": self.forecast.house.low,
                "house_growth_mid_pct": self.forecast.house.mid,
                "house_growth_high_pct": self.forecast.house.high,
            }
        if self.forecast.unit:
            f |= {
                "unit_growth_low_pct": self.forecast.unit.low,
                "unit_growth_mid_pct": self.forecast.unit.mid,
                "unit_growth_high_pct": self.forecast.unit.high,
            }
        if self.median_price_house is not None:
            f["median_price_house"] = self.median_price_house
        if self.cash_rate_pct is not None:
            f["cash_rate_pct"] = self.cash_rate_pct
            f["mortgage_rate_pct"] = round(self.cash_rate_pct + lender_margin_pp, 2)
        if self.affordability_ratio is not None:
            f["affordability_pct"] = round(self.affordability_ratio * 100, 1)
        if self.required_income_annual is not None:
            f["required_income_annual"] = round(self.required_income_annual)
            f["stress_threshold_pct"] = 30.0
        if self.summary:
            for key in ("population", "dwellings"):
                if isinstance(self.summary.get(key), int | float):
                    f[key] = float(self.summary[key])
        return f


def collect(
    client: MicroburbsClient,
    suburb: str,
    week: date | None = None,
    cash_rate_pct: float | None = None,
    lender_margin_pp: float = 2.5,
) -> SuburbSnapshot:
    snap = SuburbSnapshot(suburb=suburb, week=week or date.today())

    def attempt(name: str, fn):  # one failed endpoint must not sink the whole snapshot
        try:
            resp = fn()
            snap.raw[name] = resp.raw
            return resp.data if resp.available else None
        except MicroburbsError as exc:
            snap.errors[name] = f"{exc.status}"
            return None

    snap.summary = attempt("summary", lambda: client.suburb_summary(suburb))
    forecast_data = attempt("forecast_sale", lambda: client.suburb_forecast_sale(suburb))
    if forecast_data is not None:
        try:
            snap.forecast = parse_forecast(forecast_data)
        except ValueError as exc:
            snap.errors["forecast_parse"] = str(exc)

    median_data = attempt("median_sale_price", lambda: client.suburb_median_sale_price(suburb))
    snap.median_price_house = parse_median_prices(median_data).house
    income_data = attempt("income", lambda: client.suburb_household_income(suburb))
    if income_data is not None:
        try:
            income = parse_household_income(income_data)
            snap.household_income_weekly = income.median_weekly if income else None
        except ValueError as exc:
            snap.errors["income_parse"] = str(exc)
    snap.cash_rate_pct = cash_rate_pct

    if snap.median_price_house and snap.household_income_weekly and cash_rate_pct is not None:
        snap.affordability_ratio = analysis.affordability_ratio(
            analysis.AffordabilityInputs(
                price=snap.median_price_house,
                household_income_weekly=snap.household_income_weekly,
                cash_rate_pct=cash_rate_pct,
                lender_margin_pp=lender_margin_pp,
            )
        )
    if snap.median_price_house and cash_rate_pct is not None:
        snap.required_income_annual = analysis.required_household_income(
            snap.median_price_house, cash_rate_pct, lender_margin_pp=lender_margin_pp
        )

    return snap


def fetch_cash_rate(client: MicroburbsClient) -> float | None:
    try:
        resp = client.cash_rate()
    except MicroburbsError:
        return None
    if not resp.available:
        return None
    rate = parse_cash_rate(resp.data)
    return rate.target_pct if rate else None
