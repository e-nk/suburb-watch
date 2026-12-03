from django.core.management.base import BaseCommand, CommandError

from suburbwatch_core.client import MicroburbsClient
from suburbwatch_core.config import get_settings
from watch.models import Suburb
from watch.series_pipeline import refresh_series


class Command(BaseCommand):
    help = "Fetch price and rent history for each suburb, plus cash rate and CPI."

    def add_arguments(self, parser):
        parser.add_argument("--suburb", action="append", help="Limit to these SAL names")

    def handle(self, *args, **opts):
        settings = get_settings()
        qs = Suburb.objects.all()
        if opts["suburb"]:
            qs = qs.filter(name__in=opts["suburb"])
        if not qs.exists():
            raise CommandError("No suburbs. Run `manage.py seed_sandbox` first.")
        with MicroburbsClient(settings=settings) as client:
            run = refresh_series(client, qs)
        self.stdout.write(
            self.style.SUCCESS(
                f"Run {run.id}: {run.status}, {run.call_count} calls, {run.total_cost_cents}c"
            )
        )
        if run.status != run.Status.SUCCEEDED:
            self.stdout.write(run.notes)
