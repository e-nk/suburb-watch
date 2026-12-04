"""The weekly digest: what changed this week in each suburb a subscriber watches.

Built from data we already hold: price history, the forecast snapshots we store every week
(so we can say how the forecast moved), RBA decisions, and approved commentary only.
Unsubscribe links are signed tokens, so no extra database column is needed.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, timedelta
from urllib.parse import quote

import pandas as pd
from django.conf import settings
from django.core import signing
from django.core.mail import send_mail
from django.template.loader import render_to_string

from suburbwatch_core import series as core_series

from .models import Commentary, EconomicSeries, Snapshot, Subscriber, Suburb, SuburbSeries

log = logging.getLogger(__name__)

UNSUBSCRIBE_SALT = "suburbwatch.unsubscribe"


# ---------- unsubscribe tokens ----------
def unsubscribe_token(sub: Subscriber) -> str:
    return signing.dumps(sub.pk, salt=UNSUBSCRIBE_SALT)


def subscriber_from_token(token: str) -> Subscriber | None:
    try:
        pk = signing.loads(token, salt=UNSUBSCRIBE_SALT)
    except signing.BadSignature:
        return None
    return Subscriber.objects.filter(pk=pk).first()


# ---------- content ----------
@dataclass
class SuburbDigest:
    name: str
    url: str
    price_now: float | None
    change_month_pct: float | None
    change_year_pct: float | None
    forecast_mid: float | None
    forecast_low: float | None
    forecast_high: float | None
    forecast_prev_mid: float | None
    note_headline: str | None
    note_body: str | None

    @property
    def forecast_move(self) -> float | None:
        if self.forecast_mid is None or self.forecast_prev_mid is None:
            return None
        return round(self.forecast_mid - self.forecast_prev_mid, 2)


def _pct(a: float, b: float) -> float:
    return round((a / b - 1) * 100, 1)


def suburb_digest(suburb: Suburb) -> SuburbDigest:
    price_now = change_m = change_y = None
    row = SuburbSeries.objects.filter(suburb=suburb, metric="price").first()
    if row:
        house = core_series.parse_property_series(row.data, "price").get("house")
        if house is not None:
            m = core_series.to_month_end(house)
            price_now = float(m.iloc[-1])
            if len(m) > 1:
                change_m = _pct(m.iloc[-1], m.iloc[-2])
            if len(m) > 12:
                change_y = _pct(m.iloc[-1], m.iloc[-13])

    snaps = list(Snapshot.objects.filter(suburb=suburb).order_by("-week")[:2])
    latest = snaps[0] if snaps else None
    prev = snaps[1] if len(snaps) > 1 else None
    note = None
    if latest is not None:
        note = Commentary.objects.filter(snapshot=latest, status=Commentary.Status.APPROVED).first()

    return SuburbDigest(
        name=suburb.name,
        url=f"{settings.SITE_URL}/suburbs/{quote(suburb.name, safe='')}",
        price_now=price_now,
        change_month_pct=change_m,
        change_year_pct=change_y,
        forecast_mid=latest.house_growth_mid if latest else None,
        forecast_low=latest.house_growth_low if latest else None,
        forecast_high=latest.house_growth_high if latest else None,
        forecast_prev_mid=prev.house_growth_mid if prev else None,
        note_headline=note.headline if note else None,
        note_body=note.body if note else None,
    )


def rate_news(today: date) -> tuple[float | None, str]:
    """The cash rate now, and one sentence on what the RBA did in the last seven days."""
    row = EconomicSeries.objects.filter(key="cash_rate").first()
    if not row:
        return None, ""
    decisions = core_series.parse_cash_rate_decisions(row.data)
    now = core_series.cash_rate_on(decisions, pd.Timestamp(today))
    recent = decisions[decisions.index > pd.Timestamp(today - timedelta(days=7))]
    recent = recent[recent.index <= pd.Timestamp(today)]
    if recent.empty:
        return now, f"No change to the cash rate this week. It stays at {now:.2f}%."
    before = core_series.cash_rate_on(decisions, recent.index[0] - pd.Timedelta(days=1))
    bps = round((now - before) * 100)
    verb = "raised" if bps > 0 else "cut"
    return now, f"The RBA {verb} the cash rate by {abs(bps)} basis points to {now:.2f}%."


@dataclass
class Welcome:
    """Sent the moment someone subscribes, so they see the real email straight away."""

    added: list[str]  # suburbs this subscribe call added
    first: bool  # a brand-new subscriber, not someone adding a suburb


def build_digest(
    sub: Subscriber, today: date | None = None, welcome: Welcome | None = None
) -> dict | None:
    """Everything the email template needs, or None if the subscriber watches nothing."""
    suburbs = list(sub.suburbs.order_by("name"))
    if not suburbs:
        return None
    today = today or date.today()
    rate_now, rate_line = rate_news(today)
    items = [suburb_digest(s) for s in suburbs]
    if len(items) == 1:
        d = items[0]
        bit = f"forecast {d.forecast_mid:.2f}%" if d.forecast_mid is not None else "this week"
        subject = f"{d.name} this week: {bit}"
    else:
        subject = "Your suburbs this week: " + ", ".join(i.name for i in items[:3])
    if welcome is not None:
        added = " and ".join(welcome.added)
        subject = (
            f"You're subscribed: {added} every Monday"
            if welcome.first
            else f"{added} added to your Monday email"
        )
    return {
        "subject": subject,
        "email": sub.email,
        "welcome": welcome,
        "week_of": today,
        "rate_now": rate_now,
        "rate_line": rate_line,
        "items": items,
        "site_url": settings.SITE_URL,
        "unsubscribe_url": f"{settings.SITE_URL}/unsubscribe?token={unsubscribe_token(sub)}",
    }


def render_digest(ctx: dict) -> tuple[str, str, str]:
    """(subject, plain text, html)."""
    return (
        ctx["subject"],
        render_to_string("watch/digest.txt", ctx),
        render_to_string("watch/digest.html", ctx),
    )


def send_welcome(sub: Subscriber, added: list[str], first: bool) -> bool:
    """Send the first digest now. Returns False instead of raising: a mail outage must not
    undo a subscription the person has already made."""
    ctx = build_digest(sub, welcome=Welcome(added=added, first=first))
    if ctx is None:
        return False
    subject, text, html = render_digest(ctx)
    try:
        send_mail(subject, text, settings.DEFAULT_FROM_EMAIL, [sub.email], html_message=html)
    except Exception:
        log.exception("Welcome email to %s failed", sub.email)
        return False
    return settings.EMAIL_DELIVERS
