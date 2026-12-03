import json
from datetime import date
from pathlib import Path

import httpx
import pytest
from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import Client as DjangoClient

from suburbwatch_core.client import MicroburbsClient
from suburbwatch_core.config import Settings
from watch.models import Commentary, PipelineRun, Snapshot, Subscriber, Suburb
from watch.pipeline import monday_of, run_pipeline

FIX = Path(__file__).resolve().parents[3] / "core" / "tests" / "fixtures"
SETTINGS = Settings(
    microburbs_api_key="test", microburbs_base_url="https://x.test", anthropic_api_key=None
)


def fake_microburbs(request: httpx.Request) -> httpx.Response:
    routes = {
        "/hero/summary": "hero_summary.json",
        "/forecast/sale": "forecast_sale.bondi.json",
        "/median-sale-price": "median_sale_price.bondi.json",
        "/cash-rate": "cash_rate.json",
        "/demographics/income": "demographics_income.bondi.json",
    }
    for suffix, fixture in routes.items():
        if request.url.path.endswith(suffix):
            body = json.loads((FIX / fixture).read_text())
            return httpx.Response(200, json=body, headers={"x-cost-cents": "0"})
    return httpx.Response(403, json={"message": "not in sandbox"})


@pytest.fixture
def seeded(db):
    call_command("seed_sandbox", verbosity=0)
    return Suburb.objects.get(name="Belmont North")


@pytest.fixture
def mb():
    return MicroburbsClient(settings=SETTINGS, transport=httpx.MockTransport(fake_microburbs))


def test_seed_creates_nine(seeded):
    assert Suburb.objects.count() == 9


def test_pipeline_end_to_end(seeded, mb):
    run = run_pipeline(mb, [seeded], SETTINGS, week=date(2026, 12, 3))
    assert run.status == PipelineRun.Status.SUCCEEDED
    assert run.call_count == 5  # cash rate + 4 per suburb

    snap = Snapshot.objects.get(suburb=seeded)
    assert snap.week == date(2026, 11, 30)  # normalised to Monday
    assert snap.house_growth_mid == 6.83
    assert snap.median_price_house == 4_080_000
    assert snap.cash_rate_pct == 4.35
    assert snap.household_income_weekly == 2550.0
    assert snap.affordability_ratio == pytest.approx(1.94, abs=0.01)
    assert snap.required_income_annual == pytest.approx(855_500, rel=0.005)

    seeded.refresh_from_db()
    assert seeded.postcode == "2280" and seeded.population == 6280

    c = snap.commentary
    assert c.status == Commentary.Status.DRAFT and c.factcheck["passed"]


def test_pipeline_rerun_same_week_updates_not_duplicates(seeded, mb):
    run_pipeline(mb, [seeded], SETTINGS, week=date(2026, 12, 3))
    run_pipeline(mb, [seeded], SETTINGS, week=date(2026, 12, 4))
    assert Snapshot.objects.count() == 1


def test_failed_factcheck_is_quarantined(seeded, mb):
    from suburbwatch_core import factcheck
    from suburbwatch_core.commentary import Commentary as CoreCommentary

    def liar(name, facts):
        text = "Prices will jump 12.5% next year."
        return CoreCommentary("Boom", text, "fake", factcheck.check(text, facts))

    run_pipeline(mb, [seeded], SETTINGS, commentary_fn=liar)
    assert Commentary.objects.get().status == Commentary.Status.FAILED_CHECK


def test_api_hides_unapproved_commentary(seeded, mb):
    run_pipeline(mb, [seeded], SETTINGS)
    http = DjangoClient()
    body = http.get("/api/suburbs/Belmont North").json()
    assert body["latest"]["house_growth"] == {"low": -0.816, "mid": 6.83, "high": 8.84}
    assert body["latest"]["commentary"] is None

    Commentary.objects.update(status=Commentary.Status.APPROVED)
    body = http.get("/api/suburbs/Belmont North").json()
    assert body["latest"]["commentary"]["headline"]


def test_admin_approve_blocks_failed_checks(seeded, mb):
    run_pipeline(mb, [seeded], SETTINGS)
    Commentary.objects.update(factcheck={"passed": False, "unmatched": ["9%"]})
    admin = User.objects.create_superuser("a", "a@x.com", "pw")
    http = DjangoClient()
    http.force_login(admin)
    c = Commentary.objects.get()
    http.post(
        "/admin/watch/commentary/",
        {"action": "approve", "_selected_action": [c.pk]},
    )
    c.refresh_from_db()
    assert c.status != Commentary.Status.APPROVED


def test_subscribe(seeded):
    http = DjangoClient()
    r = http.post(
        "/api/subscribe",
        {"email": "Enock@Example.com", "suburbs": ["Bondi", "Belmont North"]},
        content_type="application/json",
    )
    assert r.status_code == 201
    assert r.json()["suburbs"] == ["Belmont North", "Bondi"]
    assert Subscriber.objects.get().email == "enock@example.com"

    r = http.post(
        "/api/subscribe",
        {"email": "x@y.com", "suburbs": ["Atlantis"]},
        content_type="application/json",
    )
    assert r.status_code == 422


def test_monday_of():
    assert monday_of(date(2026, 12, 6)) == date(2026, 11, 30)


def test_openapi_export(tmp_path, db):
    out = tmp_path / "openapi.json"
    call_command("export_openapi", out=str(out), verbosity=0)
    schema = json.loads(out.read_text())
    assert "/api/suburbs/{name}" in schema["paths"]
