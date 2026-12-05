"""prune_data keeps 30 days of Microburbs data and nothing older (API terms 6.3)."""

from datetime import timedelta
from io import StringIO

import pytest
from django.core.management import call_command
from django.utils import timezone

from watch.models import Commentary, EconomicSeries, Snapshot, SuburbSeries

pytestmark = pytest.mark.django_db


def test_prune_removes_only_old_data(watcher):
    bondi = watcher.suburbs.get()
    today = timezone.now().date()
    old = Snapshot.objects.create(suburb=bondi, week=today - timedelta(days=45))
    Commentary.objects.create(snapshot=old, headline="old", body="old", model="template")
    fresh = Snapshot.objects.create(suburb=bondi, week=today - timedelta(days=7))
    # Series from the fixture are fresh; age one of them past the cutoff.
    stale = SuburbSeries.objects.filter(suburb=bondi).first()
    SuburbSeries.objects.filter(pk=stale.pk).update(fetched_at=timezone.now() - timedelta(days=31))

    out = StringIO()
    call_command("prune_data", "--dry-run", stdout=out)
    assert Snapshot.objects.filter(pk=old.pk).exists()  # dry run deletes nothing

    call_command("prune_data", stdout=out)
    assert not Snapshot.objects.filter(pk=old.pk).exists()
    assert not Commentary.objects.filter(headline="old").exists()  # went with its snapshot
    assert Snapshot.objects.filter(pk=fresh.pk).exists()
    assert not SuburbSeries.objects.filter(pk=stale.pk).exists()
    assert EconomicSeries.objects.exists()  # fresh: kept
    assert "deleted 1 snapshots" in out.getvalue()
