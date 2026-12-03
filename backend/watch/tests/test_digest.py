"""Weekly digest: content, email rendering, sending, preview and unsubscribe."""

from datetime import date

import pytest
from django.core import mail
from django.core.management import call_command
from django.test import Client as DjangoClient

from watch.digest import build_digest, render_digest, unsubscribe_token
from watch.models import Commentary, Snapshot, Subscriber, Suburb
from watch.series_pipeline import refresh_series
from watch.tests.test_timeline_api import client as fake_client


@pytest.fixture
def watcher(db):
    call_command("seed_sandbox", verbosity=0)
    bondi = Suburb.objects.get(name="Bondi")
    refresh_series(fake_client(), [bondi])
    Snapshot.objects.create(
        suburb=bondi,
        week=date(2026, 11, 23),
        house_growth_low=-1.0,
        house_growth_mid=6.5,
        house_growth_high=8.5,
    )
    latest = Snapshot.objects.create(
        suburb=bondi,
        week=date(2026, 11, 30),
        house_growth_low=-0.816,
        house_growth_mid=6.83,
        house_growth_high=8.84,
    )
    Commentary.objects.create(
        snapshot=latest,
        headline="Bondi this week",
        body="Reviewed note.",
        model="template",
        status=Commentary.Status.APPROVED,
        factcheck={"passed": True},
    )
    sub = Subscriber.objects.create(email="enock@example.com")
    sub.suburbs.add(bondi)
    return sub


def test_digest_content(watcher):
    ctx = build_digest(watcher, today=date(2026, 12, 3))
    item = ctx["items"][0]
    assert item.price_now == 4_080_000
    assert item.change_year_pct == -4.0  # Dec 2025 $4.25m -> Dec 2026 $4.08m
    assert item.forecast_move == 0.33  # 6.50% last week -> 6.83%
    assert item.note_body == "Reviewed note."
    assert ctx["subject"] == "Bondi this week: forecast 6.83%"
    assert "stays at 4.35%" in ctx["rate_line"]


def test_rate_change_week_is_reported(watcher):
    ctx = build_digest(watcher, today=date(2026, 5, 8))  # two days after the May 2026 hike
    assert ctx["rate_line"] == "The RBA raised the cash rate by 25 basis points to 4.35%."


def test_unapproved_note_is_never_sent(watcher):
    Commentary.objects.update(status=Commentary.Status.DRAFT)
    assert build_digest(watcher).get("items")[0].note_body is None


def test_render_has_numbers_and_unsubscribe(watcher):
    subject, text, html = render_digest(build_digest(watcher, today=date(2026, 12, 3)))
    for s in (text, html):
        assert "$4.08m" in s and "6.83%" in s and "/unsubscribe?token=" in s
    assert "6.50%" in html  # last week's forecast shown


def test_send_digest_command(watcher):
    Subscriber.objects.create(email="nobody@example.com")  # watches nothing: skipped
    call_command("send_digest", verbosity=0)
    assert len(mail.outbox) == 1
    msg = mail.outbox[0]
    assert msg.to == ["enock@example.com"] and "Bondi" in msg.subject
    assert msg.alternatives[0][1] == "text/html"


def test_unsubscribe_deletes_subscriber(watcher):
    token = unsubscribe_token(watcher)
    http = DjangoClient()
    r = http.post("/api/unsubscribe", {"token": token}, content_type="application/json")
    assert r.status_code == 200 and r.json()["email"] == "enock@example.com"
    assert not Subscriber.objects.exists()
    again = http.post("/api/unsubscribe", {"token": token}, content_type="application/json")
    assert again.status_code == 400
    forged = http.post("/api/unsubscribe", {"token": token + "x"}, content_type="application/json")
    assert forged.status_code == 400


def test_subscribe_adds_rather_than_replaces(watcher):
    http = DjangoClient()
    r = http.post(
        "/api/subscribe",
        {"email": "enock@example.com", "suburbs": ["St Kilda (Vic.)"]},
        content_type="application/json",
    )
    assert r.status_code == 200
    assert r.json()["suburbs"] == ["Bondi", "St Kilda (Vic.)"]


def test_preview_only_in_debug(watcher, settings):
    settings.DEBUG = False
    assert DjangoClient().get("/api/digest/preview?email=enock@example.com").status_code == 404
    settings.DEBUG = True
    r = DjangoClient().get("/api/digest/preview?email=enock@example.com")
    assert r.status_code == 200 and b"Open the Bondi timeline" in r.content
