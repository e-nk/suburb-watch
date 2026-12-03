"""Timeline analysis, pinned to real Bondi data saved from the Microburbs sandbox (Dec 2026)."""

import json
from pathlib import Path

import pandas as pd
import pytest

from suburbwatch_core import series, timeline

FIX = Path(__file__).parent / "fixtures"
AS_OF = pd.Timestamp("2026-12-03")


def load(name):
    return json.loads((FIX / name).read_text())["data"]


@pytest.fixture(scope="module")
def data():
    price = series.parse_property_series(load("bondi_price_series.json"), "price")
    rent = series.parse_property_series(load("bondi_rent_series.json"), "rent")
    return {
        "house": series.to_month_end(price["house"]),
        "unit": series.to_month_end(price["unit"]),
        "rent_house": series.to_month_end(rent["house"]),
        "cash": series.parse_cash_rate_decisions(load("cash_rate_series.json")),
        "cpi": series.parse_cpi(load("cpi_quarterly.json")),
    }


# ---------- parsers ----------
def test_month_end_collapses_weekly_data(data):
    h = data["house"]
    assert len(h) == 180  # Jan 2012 to Dec 2026, one per month despite weekly data from 2022
    assert h.iloc[0] == 1_300_000 and h.iloc[-1] == 4_080_000


def test_rent_gaps_stay_gaps(data):
    r = data["rent_house"]
    assert pd.Timestamp("2015-04-30") not in r.index  # source has no Mar-May 2015


def test_cash_rate_cross_check_and_lookup(data):
    c = data["cash"]
    assert series.cash_rate_on(c, pd.Timestamp("2015-01-31")) == 2.5
    assert series.cash_rate_on(c, pd.Timestamp("2021-06-30")) == 0.1
    assert series.cash_rate_on(c, AS_OF) == 4.35


def test_cash_rate_rejects_inconsistent_change():
    d = load("cash_rate_series.json")
    d["points"][-1]["change_bps"] = 50  # last real change was +25
    with pytest.raises(series.SeriesError, match="change"):
        series.parse_cash_rate_decisions(d)


def test_cpi_refuses_wrong_series():
    d = load("cpi_quarterly.json")
    d["item"] = "housing"
    with pytest.raises(series.SeriesError, match="all-groups"):
        series.parse_cpi(d)


def test_cpi_lookup_carries_latest_forward(data):
    cpi = data["cpi"]
    assert series.cpi_for(cpi, pd.Timestamp("2015-01-31")) == 74.16
    assert series.cpi_for(cpi, AS_OF) == 102.31  # Dec 2026 uses the latest quarter (Q2 2026)


# ---------- analysis ----------
def test_growth_nominal_and_real(data):
    h = data["house"]
    yrs = timeline.years_between(h.index[0], AS_OF)
    assert timeline.cagr_pct(h.iloc[0], h.iloc[-1], yrs) == pytest.approx(8.01, abs=0.01)
    real = timeline.deflate(h, data["cpi"])
    assert timeline.cagr_pct(real.iloc[0], real.iloc[-1], yrs) == pytest.approx(5.22, abs=0.01)


def test_drawdown_nominal_recovered_real_not(data):
    nominal = timeline.drawdown(data["house"])
    assert nominal.max_drawdown_pct == -24.0
    assert nominal.peak_date == pd.Timestamp("2022-03-31")
    assert nominal.recovered_date == pd.Timestamp("2024-11-30")
    real = timeline.drawdown(timeline.deflate(data["house"], data["cpi"]))
    assert real.max_drawdown_pct == -29.6
    assert real.recovered_date is None
    assert real.current_drawdown_pct == -14.2


def test_smoothed_yield(data):
    y = timeline.smoothed_gross_yield_pct(data["rent_house"], data["house"])
    assert round(y.iloc[-1], 2) == 2.36


def test_calendar_year_returns(data):
    r = timeline.calendar_year_returns_pct(data["house"])
    assert r[pd.Timestamp("2021-12-31")] == 32.5
    assert r[pd.Timestamp("2022-12-31")] == -4.9


def test_carry():
    assert timeline.carry_pct(2.36, 4.35) == -4.49


def test_time_capsule_jan_2015(data):
    tc = timeline.time_capsule(
        data["house"], data["cpi"], data["cash"], pd.Timestamp("2015-01-01"), AS_OF
    )
    assert tc.price_paid == 1_830_000 and tc.multiple == 2.23
    assert tc.cagr_nominal_pct == 7.01 and tc.cagr_real_pct == 4.14
    assert tc.years == 11.8 and tc.multiple_real == 1.62
    assert tc.price_paid_real == 2_524_640
    assert tc.cash_rate_then_pct == 2.5 and tc.cash_rate_now_pct == 4.35
    assert tc.worst_fall_real.recovered_date is None
    assert tc.as_dict()["bought"] == "2015-01-31"
