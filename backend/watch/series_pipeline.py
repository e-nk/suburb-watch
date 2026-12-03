"""Fetch and store history series. Validates every payload with the strict parsers before saving.

A payload that fails to parse is recorded as an error and not stored, so the database only
ever holds series the analysis can read.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from decimal import Decimal
from typing import Any
from urllib.parse import quote

from django.utils import timezone

from suburbwatch_core import endpoints
from suburbwatch_core import series as core_series
from suburbwatch_core.client import MicroburbsClient, MicroburbsError

from .models import ApiCall, EconomicSeries, PipelineRun, Suburb, SuburbSeries


def _last_date(parsed: Any):
    if isinstance(parsed, dict):
        return max(s.index[-1] for s in parsed.values()).date()
    return parsed.index[-1].date()


def _fetch(
    client: MicroburbsClient, path: str, parse: Callable[[Any], Any], errors: dict, key: str
):
    """Fetch, parse strictly, return (data, last_date) or None with the reason in `errors`."""
    try:
        resp = client.get(path)
    except MicroburbsError as exc:
        errors[key] = f"HTTP {exc.status}"
        return None
    if not resp.available:
        errors[key] = "no data"
        return None
    try:
        parsed = parse(resp.data)
    except core_series.SeriesError as exc:
        errors[key] = f"invalid: {exc}"
        return None
    return resp.data, _last_date(parsed)


def refresh_series(client: MicroburbsClient, suburbs: Iterable[Suburb]) -> PipelineRun:
    run = PipelineRun.objects.create(notes="series refresh")
    errors: dict[str, str] = {}
    try:
        for key, path, parse in (
            (
                EconomicSeries.Key.CASH_RATE,
                endpoints.CASH_RATE_SERIES,
                core_series.parse_cash_rate_decisions,
            ),
            (EconomicSeries.Key.CPI, endpoints.CPI_QUARTERLY, core_series.parse_cpi),
        ):
            got = _fetch(client, path, parse, errors, key)
            if got:
                EconomicSeries.objects.update_or_create(
                    key=key, defaults={"data": got[0], "last_date": got[1]}
                )

        for suburb in suburbs:
            for metric, template in (
                (SuburbSeries.Metric.PRICE, endpoints.SUBURB_PRICE_SERIES),
                (SuburbSeries.Metric.RENT, endpoints.SUBURB_RENT_SERIES),
            ):
                got = _fetch(
                    client,
                    template.format(suburb=quote(suburb.name, safe="")),
                    lambda d, m=metric: core_series.parse_property_series(d, m),
                    errors,
                    f"{suburb.name}/{metric}",
                )
                if got:
                    SuburbSeries.objects.update_or_create(
                        suburb=suburb,
                        metric=metric,
                        defaults={"data": got[0], "last_date": got[1], "run": run},
                    )
        run.status = PipelineRun.Status.PARTIAL if errors else PipelineRun.Status.SUCCEEDED
        run.notes = "series refresh" + (f"; errors: {errors}" if errors else "")
    except Exception as exc:
        run.status = PipelineRun.Status.FAILED
        run.notes = f"series refresh failed: {exc!r}"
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
