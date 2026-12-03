import json
from datetime import date
from pathlib import Path

import httpx
import pytest

from suburbwatch_core import analysis, commentary, factcheck
from suburbwatch_core.client import MicroburbsClient, MicroburbsError
from suburbwatch_core.config import Settings
from suburbwatch_core.parsing import (
    ForecastBand,
    parse_cash_rate,
    parse_forecast,
    parse_household_income,
    parse_median_prices,
)
from suburbwatch_core.snapshot import collect

FIXTURES = Path(__file__).parent / "fixtures"


def load(name):
    return json.loads((FIXTURES / name).read_text())


# ---------- analysis ----------
def test_monthly_repayment_matches_known_value():
    # $500k, 6% p.a., 30 years -> $2,997.75 (textbook figure)
    assert analysis.monthly_repayment(500_000, 6.0, 30) == pytest.approx(2997.75, abs=0.01)


def test_zero_rate_is_straight_line():
    assert analysis.monthly_repayment(360_000, 0, 30) == pytest.approx(1000)


def test_affordability_and_sensitivity_direction():
    inputs = analysis.AffordabilityInputs(
        price=1_000_000, household_income_weekly=2500, cash_rate_pct=3.6
    )
    base = analysis.affordability_ratio(inputs)
    assert 0.3 < base < 0.6
    df = analysis.rate_sensitivity(inputs)
    assert list(df["delta_bp"]) == [-50, -25, 0, 25, 50]
    assert df["monthly_repayment"].is_monotonic_increasing
    assert df.loc[df.delta_bp == 0, "repayment_change"].iloc[0] == 0


# ---------- parsing ----------
def test_parse_forecast_converts_fractions_to_percent():
    f = parse_forecast(load("forecast_sale.bondi.json")["data"])
    assert (f.house.low, f.house.mid, f.house.high) == (-0.816, 6.83, 8.84)
    assert f.house.confidence_level == "High"
    assert f.unit.mid == 7.25
    assert f.as_of == date(2026, 5, 31)


def test_parse_median_prices():
    m = parse_median_prices(load("median_sale_price.bondi.json")["data"])
    assert m.house == 4_080_000 and m.unit == 1_480_000


def test_parse_cash_rate_is_already_percent():
    r = parse_cash_rate(load("cash_rate.json")["data"])
    assert r.target_pct == 4.35 and r.last_action == "HIKE"


def test_band_rejects_disorder():
    with pytest.raises(ValueError):
        ForecastBand(low=5, mid=2, high=6)


# ---------- fact-check ----------
FACTS = {"median_price_house": 1_240_000, "cash_rate_pct": 3.6, "house_growth_mid_pct": 4.2}


@pytest.mark.parametrize(
    "text",
    [
        "Median house price is $1.24m and growth is 4.2%.",
        "Median near $1.2m with the cash rate at 3.6%.",
        "The median sits at $1,240,000 in 2026.",  # year ignored
    ],
)
def test_factcheck_passes(text):
    assert factcheck.check(text, FACTS).passed


@pytest.mark.parametrize(
    "text,bad",
    [
        ("Growth of 5.1% is expected.", "5.1%"),
        ("Prices hit $1.3m.", "$1.3m"),
        ("The cash rate is 3.85%.", "3.85%"),
    ],
)
def test_factcheck_catches_invented_numbers(text, bad):
    result = factcheck.check(text, FACTS)
    assert not result.passed
    assert bad in [n.text for n in result.unmatched]


def test_basis_points_convert():
    assert factcheck.check("A 25bp cut", {"delta": 0.25}).passed


# ---------- commentary ----------
def test_template_commentary_always_passes_its_own_check():
    facts = {
        "house_growth_low_pct": 1.5,
        "house_growth_mid_pct": 4.2,
        "house_growth_high_pct": 6.8,
        "cash_rate_pct": 3.6,
        "affordability_pct": 41.3,
    }
    c = commentary.generate("Bondi", facts, settings=Settings(anthropic_api_key=None))
    assert c.model == "template"
    assert c.factcheck.passed, c.factcheck.unmatched


class _FakeMsg:
    def __init__(self, text):
        self.content = [type("B", (), {"text": text})()]


class _FakeAnthropic:
    def __init__(self, text):
        self.messages = self
        self._text = text

    def create(self, **_):
        return _FakeMsg(self._text)


def test_hallucinated_llm_output_fails_check():
    fake = _FakeAnthropic('{"headline": "Bondi booms", "body": "Prices will rise 9.5% this year."}')
    c = commentary.generate(
        "Bondi", {"house_growth_mid_pct": 4.2}, settings=Settings(), anthropic_client=fake
    )
    assert not c.factcheck.passed


# ---------- client ----------
def _client(handler):
    return MicroburbsClient(
        settings=Settings(microburbs_api_key="test", microburbs_base_url="https://x.test"),
        transport=httpx.MockTransport(handler),
    )


def test_client_records_cost_and_encodes_names():
    seen = {}

    def handler(request):
        seen["path"] = request.url.raw_path.decode()
        seen["auth"] = request.headers["authorization"]
        return httpx.Response(200, json={"data": {"ok": 1}}, headers={"x-cost-cents": "0.5"})

    c = _client(handler)
    r = c.suburb_summary("St Kilda (Vic.)")
    assert r.data == {"ok": 1}
    assert seen["path"] == "/v1/suburbs/St%20Kilda%20%28Vic.%29/hero/summary"
    assert seen["auth"] == "Bearer test"
    assert c.total_cost_cents == 0.5


def test_client_404_no_data_is_not_an_error():
    c = _client(
        lambda r: httpx.Response(
            404,
            json={"data": None, "available": False, "reason": "x"},
            headers={"x-cost-cents": "0"},
        )
    )
    r = c.property_profile("GANSW1")
    assert r.available is False and r.data is None


def test_client_403_raises():
    c = _client(lambda r: httpx.Response(403, json={"message": "sandbox"}))
    with pytest.raises(MicroburbsError) as e:
        c.cash_rate()
    assert e.value.status == 403


def test_collect_survives_partial_failure():
    def handler(request):
        p = request.url.path
        if p.endswith("/hero/summary"):
            return httpx.Response(200, json=load("hero_summary.json"))
        if p.endswith("/forecast/sale"):
            return httpx.Response(200, json=load("forecast_sale.bondi.json"))
        return httpx.Response(403, json={"message": "nope"})

    snap = collect(_client(handler), "Belmont North", cash_rate_pct=3.6)
    assert snap.summary["postcode"] == "2280"
    assert snap.forecast.house.mid == 6.83
    assert "median_sale_price" in snap.errors
    assert snap.affordability_ratio is None  # no price -> no ratio, and no crash
    assert snap.facts()["population"] == 6280


def test_parse_household_income_converts_annual_to_weekly():
    inc = parse_household_income(load("demographics_income.bondi.json")["data"])
    assert inc.median_annual == 132_600
    assert inc.median_weekly == 2550.0
    assert inc.brackets[">$156k"] == 0.165
    assert sum(inc.brackets.values()) == pytest.approx(1, abs=0.01)


def test_parse_household_income_rejects_inconsistent_median():
    rows = load("demographics_income.bondi.json")["data"]
    rows[0] = {**rows[0], "median_income": 999}
    with pytest.raises(ValueError, match="inconsistent"):
        parse_household_income(rows)


def test_parse_household_income_rejects_missing_brackets():
    rows = load("demographics_income.bondi.json")["data"][:2]  # shares sum to 0.546
    with pytest.raises(ValueError, match="sum to"):
        parse_household_income(rows)


def test_required_income_bondi():
    need = analysis.required_household_income(4_080_000, 4.35)
    assert need == pytest.approx(855_500, rel=0.005)


def test_required_income_is_consistent_with_affordability():
    """At exactly the required income, the affordability ratio must be the stress line."""
    need = analysis.required_household_income(1_000_000, 3.6)
    ratio = analysis.affordability_ratio(
        analysis.AffordabilityInputs(
            price=1_000_000, household_income_weekly=need / 52, cash_rate_pct=3.6
        )
    )
    assert ratio == pytest.approx(0.30)
