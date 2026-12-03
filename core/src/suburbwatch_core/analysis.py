"""The analysis layer. Plain functions over plain numbers, so every result is checkable.

Affordability here means: the monthly repayment on a typical home, as a share of the
suburb's median household income. Assumptions are parameters with defaults, never buried.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass

import pandas as pd

WEEKS_PER_MONTH = 52 / 12


def monthly_repayment(principal: float, annual_rate_pct: float, years: int = 30) -> float:
    """Standard principal-and-interest amortisation."""
    if principal <= 0:
        return 0.0
    n = years * 12
    r = annual_rate_pct / 100 / 12
    if r == 0:
        return principal / n
    return principal * r * (1 + r) ** n / ((1 + r) ** n - 1)


@dataclass(frozen=True)
class AffordabilityInputs:
    price: float
    household_income_weekly: float
    cash_rate_pct: float
    lender_margin_pp: float = 2.5
    deposit_share: float = 0.20
    years: int = 30

    @property
    def mortgage_rate_pct(self) -> float:
        return self.cash_rate_pct + self.lender_margin_pp

    @property
    def loan(self) -> float:
        return self.price * (1 - self.deposit_share)


def affordability_ratio(inputs: AffordabilityInputs) -> float:
    """Monthly repayment / monthly household income. 0.30 is the common stress line."""
    monthly_income = inputs.household_income_weekly * WEEKS_PER_MONTH
    if monthly_income <= 0:
        raise ValueError("household income must be positive")
    repayment = monthly_repayment(inputs.loan, inputs.mortgage_rate_pct, inputs.years)
    return repayment / monthly_income


def rate_sensitivity(
    inputs: AffordabilityInputs, deltas_bp: Iterable[int] = (-50, -25, 0, 25, 50)
) -> pd.DataFrame:
    """How the repayment and ratio move if the cash rate moves by each delta (basis points)."""
    rows = []
    for bp in deltas_bp:
        shifted = AffordabilityInputs(
            price=inputs.price,
            household_income_weekly=inputs.household_income_weekly,
            cash_rate_pct=inputs.cash_rate_pct + bp / 100,
            lender_margin_pp=inputs.lender_margin_pp,
            deposit_share=inputs.deposit_share,
            years=inputs.years,
        )
        rows.append(
            {
                "delta_bp": bp,
                "cash_rate_pct": round(shifted.cash_rate_pct, 2),
                "mortgage_rate_pct": round(shifted.mortgage_rate_pct, 2),
                "monthly_repayment": round(
                    monthly_repayment(shifted.loan, shifted.mortgage_rate_pct, shifted.years), 2
                ),
                "affordability_ratio": round(affordability_ratio(shifted), 4),
            }
        )
    df = pd.DataFrame(rows)
    base = df.loc[df["delta_bp"] == 0, "monthly_repayment"]
    if not base.empty:
        df["repayment_change"] = (df["monthly_repayment"] - base.iloc[0]).round(2)
    return df


def project_price(price: float, annual_growth_pct: float, years: float = 1.0) -> float:
    return price * (1 + annual_growth_pct / 100) ** years


def required_household_income(
    price: float,
    cash_rate_pct: float,
    lender_margin_pp: float = 2.5,
    deposit_share: float = 0.20,
    years: int = 30,
    stress_share: float = 0.30,
) -> float:
    """Annual household income at which repayments take exactly `stress_share` of income."""
    loan = price * (1 - deposit_share)
    monthly = monthly_repayment(loan, cash_rate_pct + lender_margin_pp, years)
    return monthly * 12 / stress_share
