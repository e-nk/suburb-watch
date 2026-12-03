"""Finance analysis over a suburb's history. Plain functions over pandas Series.

Conventions: prices in dollars, rates and returns in percent, dates as Timestamps.
"Real" means deflated by headline CPI into the dollars of the latest CPI quarter.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass

import pandas as pd

from .series import cash_rate_on, cpi_for


def years_between(start: pd.Timestamp, end: pd.Timestamp) -> float:
    return (end - start).days / 365.25


def cagr_pct(start_value: float, end_value: float, years: float) -> float:
    """Compound annual growth rate, percent."""
    if start_value <= 0 or years <= 0:
        raise ValueError("cagr needs a positive start value and a positive period")
    return ((end_value / start_value) ** (1 / years) - 1) * 100


def deflate(prices: pd.Series, cpi: pd.Series) -> pd.Series:
    """Prices restated in the dollars of the latest CPI quarter."""
    latest = float(cpi.iloc[-1])
    return pd.Series({t: v * latest / cpi_for(cpi, t) for t, v in prices.items()}, name="real")


@dataclass(frozen=True)
class Drawdown:
    max_drawdown_pct: float
    peak_date: pd.Timestamp
    peak_value: float
    trough_date: pd.Timestamp
    trough_value: float
    recovered_date: pd.Timestamp | None  # first date back at or above the peak, if any
    current_drawdown_pct: float
    high_date: pd.Timestamp  # all-time high
    high_value: float

    def as_dict(self) -> dict:
        return {
            k: (v.date().isoformat() if isinstance(v, pd.Timestamp) else v)
            for k, v in asdict(self).items()
        }


def drawdown(s: pd.Series) -> Drawdown:
    """Worst peak-to-trough fall, when (and whether) it recovered, and where we are now."""
    running_peak = s.cummax()
    dd = s / running_peak - 1
    trough = dd.idxmin()
    peak = s[:trough].idxmax()
    after = s[trough:]
    recovered = after[after >= s[peak]]
    return Drawdown(
        max_drawdown_pct=round(float(dd.min()) * 100, 1),
        peak_date=peak,
        peak_value=float(s[peak]),
        trough_date=trough,
        trough_value=float(s[trough]),
        recovered_date=recovered.index[0] if len(recovered) else None,
        current_drawdown_pct=round(float(dd.iloc[-1]) * 100, 1),
        high_date=s.idxmax(),
        high_value=float(s.max()),
    )


def smoothed_gross_yield_pct(
    rent_weekly: pd.Series, price: pd.Series, window: int = 6, min_periods: int = 3
) -> pd.Series:
    """Gross yield (rent x 52 / price), with rent smoothed by a rolling median over months.

    Thin rental months swing by hundreds of dollars; the median damps that without inventing
    values. Months without enough rent observations are dropped.
    """
    rent = rent_weekly.rolling(window, min_periods=min_periods).median()
    return (rent * 52 / price * 100).dropna()


def calendar_year_returns_pct(s: pd.Series) -> pd.Series:
    """December-to-December change. The final year is year to date."""
    return (s.resample("YE").last().pct_change().dropna() * 100).round(1)


def carry_pct(gross_yield_pct: float, cash_rate_pct: float, lender_margin_pp: float = 2.5) -> float:
    """Yield minus mortgage rate, if fully financed. Negative: you pay to hold."""
    return round(gross_yield_pct - (cash_rate_pct + lender_margin_pp), 2)


@dataclass(frozen=True)
class TimeCapsule:
    bought: pd.Timestamp
    as_of: pd.Timestamp
    years: float
    price_paid: float
    price_paid_real: float
    value_now: float
    multiple: float
    multiple_real: float
    cagr_nominal_pct: float
    cagr_real_pct: float
    worst_fall_nominal: Drawdown
    worst_fall_real: Drawdown
    cash_rate_then_pct: float
    cash_rate_now_pct: float

    def as_dict(self) -> dict:
        d = asdict(self)
        d["worst_fall_nominal"] = self.worst_fall_nominal.as_dict()
        d["worst_fall_real"] = self.worst_fall_real.as_dict()
        for k in ("bought", "as_of"):
            d[k] = d[k].date().isoformat()
        return d


def time_capsule(
    price: pd.Series,
    cpi: pd.Series,
    cash_decisions: pd.Series,
    bought: pd.Timestamp,
    as_of: pd.Timestamp,
) -> TimeCapsule:
    """What buying the median home at `bought` did by `as_of`, nominal and real.

    `price` is month-end; `as_of` is the actual date of its last observation, so the holding
    period is measured to the real last data point, not to the end of that month.
    """
    held = price[price.index >= bought]
    if held.empty:
        raise ValueError("no prices on or after the purchase date")
    start, paid, now = held.index[0], float(held.iloc[0]), float(held.iloc[-1])
    real = deflate(held, cpi)
    yrs = years_between(start, as_of)
    return TimeCapsule(
        bought=start,
        as_of=as_of,
        years=round(yrs, 1),
        price_paid=paid,
        price_paid_real=round(float(real.iloc[0])),
        value_now=now,
        multiple=round(now / paid, 2),
        multiple_real=round(float(real.iloc[-1]) / float(real.iloc[0]), 2),
        cagr_nominal_pct=round(cagr_pct(paid, now, yrs), 2),
        cagr_real_pct=round(cagr_pct(float(real.iloc[0]), float(real.iloc[-1]), yrs), 2),
        worst_fall_nominal=drawdown(held),
        worst_fall_real=drawdown(real),
        cash_rate_then_pct=cash_rate_on(cash_decisions, start),
        cash_rate_now_pct=cash_rate_on(cash_decisions, as_of),
    )
