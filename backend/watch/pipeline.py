"""Weekly pipeline: Microburbs -> snapshots -> commentary drafts. All analysis lives in core."""

from __future__ import annotations

from collections.abc import Callable, Iterable
from datetime import date, timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from suburbwatch_core import commentary as core_commentary
from suburbwatch_core.client import MicroburbsClient
from suburbwatch_core.config import Settings
from suburbwatch_core.snapshot import SuburbSnapshot, collect, fetch_cash_rate

from .models import ApiCall, Commentary, PipelineRun, Snapshot, Suburb

CommentaryFn = Callable[[str, dict[str, float]], core_commentary.Commentary]


def monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


def run_pipeline(
    client: MicroburbsClient,
    suburbs: Iterable[Suburb],
    settings: Settings,
    commentary_fn: CommentaryFn | None = None,
    week: date | None = None,
) -> PipelineRun:
    week = monday_of(week or timezone.localdate())
    commentary_fn = commentary_fn or (
        lambda name, facts: core_commentary.generate(name, facts, settings=settings)
    )
    run = PipelineRun.objects.create()
    any_errors = False
    try:
        cash_rate = fetch_cash_rate(client)
        for suburb in suburbs:
            snap = collect(
                client,
                suburb.name,
                week=week,
                cash_rate_pct=cash_rate,
                lender_margin_pp=settings.lender_margin_pp,
            )
            any_errors |= bool(snap.errors)
            _save(run, suburb, snap, settings, commentary_fn)
        run.status = PipelineRun.Status.PARTIAL if any_errors else PipelineRun.Status.SUCCEEDED
    except Exception as exc:  # record, then re-raise so cron shows a failure
        run.status = PipelineRun.Status.FAILED
        run.notes = repr(exc)
        raise
    finally:
        ApiCall.objects.bulk_create(
            ApiCall(
                run=run,
                path=c.path,
                status=c.status,
                cost_cents=Decimal(str(c.cost_cents)),
                elapsed_ms=c.elapsed_ms,
            )
            for c in client.calls
        )
        run.call_count = len(client.calls)
        run.total_cost_cents = Decimal(str(client.total_cost_cents))
        run.finished_at = timezone.now()
        run.save()
    return run


@transaction.atomic
def _save(run, suburb: Suburb, snap: SuburbSnapshot, settings: Settings, commentary_fn) -> None:
    if snap.summary:
        for field in ("postcode", "lat", "lng", "population", "dwellings"):
            if snap.summary.get(field) is not None:
                setattr(suburb, field, snap.summary[field])
        suburb.save()

    house, unit = snap.forecast.house, snap.forecast.unit
    obj, _ = Snapshot.objects.update_or_create(
        suburb=suburb,
        week=snap.week,
        defaults=dict(
            run=run,
            house_growth_low=house.low if house else None,
            house_growth_mid=house.mid if house else None,
            house_growth_high=house.high if house else None,
            unit_growth_low=unit.low if unit else None,
            unit_growth_mid=unit.mid if unit else None,
            unit_growth_high=unit.high if unit else None,
            median_price_house=snap.median_price_house,
            cash_rate_pct=snap.cash_rate_pct,
            household_income_weekly=snap.household_income_weekly,
            affordability_ratio=snap.affordability_ratio,
            required_income_annual=snap.required_income_annual,
            errors=snap.errors,
            raw=snap.raw,
        ),
    )

    facts = snap.facts(settings.lender_margin_pp)
    c = commentary_fn(suburb.name, facts)
    Commentary.objects.update_or_create(
        snapshot=obj,
        defaults=dict(
            headline=c.headline[:200],
            body=c.body,
            model=c.model,
            facts=facts,
            factcheck=c.factcheck.as_dict(),
            status=(
                Commentary.Status.DRAFT if c.factcheck.passed else Commentary.Status.FAILED_CHECK
            ),
            reviewed_by=None,
            reviewed_at=None,
        ),
    )
