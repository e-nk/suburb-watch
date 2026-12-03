"""Series pipeline and timeline API, end to end on real Bondi fixtures (no network)."""

import json
from datetime import date
from pathlib import Path

import httpx
import pytest
from django.core.management import call_command
from django.test import Client as DjangoClient

from suburbwatch_core.client import MicroburbsClient
from suburbwatch_core.config import Settings
from watch.models import EconomicSeries, PipelineRun, Snapshot, Suburb, SuburbSeries
from watch.series_pipeline import refresh_series

FIX = Path(__file__).resolve().parents[3] / "core" / "tests" / "fixtures"
SETTINGS = Settings(microburbs_api_key="test", microburbs_base_url="https://x.test")
ROUTES = {
    "/median-sale-price-series": "bondi_price_series.json",
    "/median-rent-series": "bondi_rent_series.json",
    "/cash-rate/series": "cash_rate_series.json",
    "/economics/cpi": "cpi_quarterly.json",
}


def fake(request: httpx.Request) -> httpx.Response:
    for suffix, fixture in ROUTES.items():
        if request.url.path.endswith(suffix):
            body = json.loads((FIX / fixture).read_text())
            return httpx.Response(200, json=body, headers={"x-cost-cents": "0"})
    return httpx.Response(403, json={"message": "not in sandbox"})


def client(handler=fake):
    return MicroburbsClient(settings=SETTINGS, transport=httpx.MockTransport(handler))


@pytest.fixture
def bondi(db):
    call_command("seed_sandbox", verbosity=0)
    return Suburb.objects.get(name="Bondi")


@pytest.fixture
def loaded(bondi):
    refresh_series(client(), [bondi])
    return bondi


def test_refresh_stores_series_and_logs_calls(bondi):
    run = refresh_series(client(), [bondi])
    assert run.status == PipelineRun.Status.SUCCEEDED
    assert run.call_count == 4  # cash rate, CPI, price, rent
    assert SuburbSeries.objects.get(suburb=bondi, metric="price").last_date == date(2026, 12, 3)
    assert EconomicSeries.objects.get(key="cpi").last_date == date(2026, 4, 1)


def test_refresh_rejects_invalid_payload(bondi):
    def broken(request):
        if request.url.path.endswith("/economics/cpi"):
            body = json.loads((FIX / "cpi_quarterly.json").read_text())
            body["data"]["item"] = "housing"  # wrong series must not be stored
            return httpx.Response(200, json=body)
        return fake(request)

    run = refresh_series(client(broken), [bondi])
    assert run.status == PipelineRun.Status.PARTIAL
    assert "invalid" in run.notes
    assert not EconomicSeries.objects.filter(key="cpi").exists()


def test_timeline_numbers(loaded):
    r = DjangoClient().get("/api/suburbs/Bondi/timeline")
    assert r.status_code == 200
    body = r.json()
    assert len(body["nominal"]) == 180
    assert body["growth"]["cagr_nominal_pct"] == 8.01
    assert body["growth"]["cagr_real_pct"] == 5.22
    assert body["drawdown_nominal"]["recovered_date"] == "2024-11-30"
    assert body["drawdown_real"]["recovered_date"] is None
    assert body["drawdown_real"]["current_drawdown_pct"] == -14.2
    assert body["holding"]["gross_yield_pct"] == 2.36
    assert body["holding"]["carry_pct"] == -4.49
    assert body["holding"]["income_needed_annual"] == pytest.approx(855_500, rel=0.005)
    y2021 = next(y for y in body["calendar_returns"] if y["year"] == 2021)
    assert y2021 == {"year": 2021, "nominal_pct": 32.5, "real_pct": 28.0}
    assert body["capsule"] is None and body["forecast"] is None


def test_timeline_capsule_and_forecast(loaded):
    Snapshot.objects.create(
        suburb=loaded,
        week=date(2026, 11, 30),
        house_growth_low=-0.816,
        house_growth_mid=6.83,
        house_growth_high=8.84,
    )
    body = DjangoClient().get("/api/suburbs/Bondi/timeline?bought=2015-01").json()
    cap = body["capsule"]
    assert cap["cagr_nominal_pct"] == 7.01 and cap["cagr_real_pct"] == 4.14
    assert cap["worst_fall_real"]["recovered_date"] is None
    assert body["forecast"]["mid_pct"] == 6.83


def test_timeline_units(loaded):
    body = DjangoClient().get("/api/suburbs/Bondi/timeline?property_type=unit").json()
    assert body["nominal"][-1]["value"] == 1_480_000
    assert body["drawdown_real"]["recovered_date"] is None


@pytest.mark.parametrize("q,code", [("bought=2010-01", 422), ("bought=Jan", 422), ("", 404)])
def test_timeline_errors(bondi, loaded, q, code):
    name = "Bondi" if code != 404 else "Kambah"  # Kambah has no series fetched
    assert DjangoClient().get(f"/api/suburbs/{name}/timeline?{q}").status_code == code


def test_suburb_list_flags_timelines(loaded):
    body = DjangoClient().get("/api/suburbs").json()
    flags = {s["name"]: s["has_timeline"] for s in body}
    assert flags["Bondi"] is True
    assert flags["Kambah"] is False  # seeded, but no series fetched
    assert [s["name"] for s in body] == sorted(flags)
