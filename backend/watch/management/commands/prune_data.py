"""Delete Microburbs data older than 30 days.

Their API terms (clause 6.3) allow storing data for up to 30 days. The weekly job runs this
after the digest goes out. What goes: weekly snapshots (and the commentary written from
them), and any price, rent or economic series not refreshed in 30 days. What stays: pipeline
logs (timings and status codes, no Microburbs data) and subscribers' own details.
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from watch.models import EconomicSeries, Snapshot, SuburbSeries

KEEP_DAYS = 30


class Command(BaseCommand):
    help = f"Delete Microburbs data older than {KEEP_DAYS} days (API terms, clause 6.3)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Count, don't delete.")

    def handle(self, *args, **opts):
        cutoff = timezone.now() - timedelta(days=KEEP_DAYS)
        doomed = {
            "snapshots": Snapshot.objects.filter(week__lt=cutoff.date()),
            "suburb series": SuburbSeries.objects.filter(fetched_at__lt=cutoff),
            "economic series": EconomicSeries.objects.filter(fetched_at__lt=cutoff),
        }
        for label, qs in doomed.items():
            n = qs.count()
            if not opts["dry_run"]:
                qs.delete()  # snapshot commentary goes with it (on_delete=CASCADE)
            self.stdout.write(f"{'would delete' if opts['dry_run'] else 'deleted'} {n} {label}")
