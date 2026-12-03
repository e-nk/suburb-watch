"""Strict parsers for the Microburbs time series. Verified against live sandbox data (Dec 2026).

Every parser returns a pandas Series indexed by Timestamp, sorted, with no duplicates.
Shapes and quirks, as observed:
- median-sale-price-series / median-rent-series: {"house": [...], "unit": [...]}, each a list
  of {"date", "value"}. Monthly until Aug 2022, weekly after. Rent has gaps (e.g. Mar-May 2015).
- cash-rate/series: {"points": [...]} of RBA decisions with cash_rate_target in PERCENT and
  change_bps. Early 1990 decisions were announced as ranges (a "note" like "15.00 to 15.50"),
  so their change_bps does not always equal the jump between midpoints.
- economics/cpi: quarterly all-groups CPI index, {"points": [...]} with period_start.
"""

from __future__ import annotations

from typing import Any

import pandas as pd


class SeriesError(ValueError):
    """Raised when a payload does not have the shape or content we verified."""


def _points_to_series(points: Any, date_key: str, value_key: str, name: str) -> pd.Series:
    if not isinstance(points, list) or not points:
        raise SeriesError(f"{name}: expected a non-empty list")
    try:
        s = pd.Series({pd.Timestamp(p[date_key]): float(p[value_key]) for p in points}, name=name)
    except (KeyError, TypeError, ValueError) as exc:
        raise SeriesError(f"{name}: bad point ({exc})") from exc
    s = s.sort_index()
    if s.index.has_duplicates:
        raise SeriesError(f"{name}: duplicate dates")
    if (s <= 0).any():
        raise SeriesError(f"{name}: non-positive values")
    return s


# ---------- price and rent ----------
def parse_property_series(data: Any, kind: str) -> dict[str, pd.Series]:
    """Median sale-price or rent series, by property type. Returns {'house': s, 'unit': s}."""
    if not isinstance(data, dict):
        raise SeriesError(f"{kind}: expected an object")
    out = {}
    for ptype in ("house", "unit"):
        if data.get(ptype):
            out[ptype] = _points_to_series(data[ptype], "date", "value", f"{kind}.{ptype}")
    if not out:
        raise SeriesError(f"{kind}: no house or unit series")
    return out


def to_month_end(s: pd.Series) -> pd.Series:
    """One value per month: the last observation in it. Evens out the monthly-to-weekly switch.

    Months with no observation are dropped, not filled: a gap stays a gap.
    """
    return s.resample("ME").last().dropna()


# ---------- cash rate ----------
def parse_cash_rate_decisions(data: Any) -> pd.Series:
    """RBA decisions: target (percent) indexed by decision date. Cross-checks change_bps."""
    if not isinstance(data, dict) or data.get("frequency") != "decisions":
        raise SeriesError("cash rate: expected frequency 'decisions'")
    points = data.get("points")
    s = _points_to_series(points, "period", "cash_rate_target", "cash_rate")
    for prev, cur in zip(points, points[1:], strict=False):
        if prev.get("note") or cur.get("note"):
            continue  # announced as a range; midpoints don't match change_bps
        jump = round((cur["cash_rate_target"] - prev["cash_rate_target"]) * 100)
        if jump != cur["change_bps"]:
            raise SeriesError(
                f"cash rate: {cur['period']} change {cur['change_bps']}bp != {jump}bp"
            )
    return s


def cash_rate_on(decisions: pd.Series, when: pd.Timestamp) -> float:
    """The target in force on a date: the latest decision on or before it."""
    before = decisions[decisions.index <= when]
    if before.empty:
        raise SeriesError(f"cash rate: no decision on or before {when.date()}")
    return float(before.iloc[-1])


# ---------- CPI ----------
def parse_cpi(data: Any) -> pd.Series:
    """Headline CPI index, quarterly, indexed by quarter start. Refuses any other series."""
    if not isinstance(data, dict):
        raise SeriesError("cpi: expected an object")
    if data.get("item") != "all-groups" or data.get("frequency") != "quarterly":
        raise SeriesError(
            f"cpi: expected all-groups quarterly, got {data.get('item')} {data.get('frequency')}"
        )
    return _points_to_series(data.get("points"), "period_start", "index", "cpi")


def cpi_for(cpi: pd.Series, when: pd.Timestamp) -> float:
    """CPI for the quarter containing `when`. After the last published quarter, the latest."""
    quarter_start = pd.Timestamp(when.year, (when.quarter - 1) * 3 + 1, 1)
    if quarter_start < cpi.index[0]:
        raise SeriesError(f"cpi: no index for {when.date()}")
    return float(cpi[cpi.index <= quarter_start].iloc[-1])
