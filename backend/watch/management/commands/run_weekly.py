from django.core.management.base import BaseCommand, CommandError
from suburbwatch_core.client import MicroburbsClient
from suburbwatch_core.config import get_settings

from watch.models import Suburb
from watch.pipeline import run_pipeline


class Command(BaseCommand):
    help = "Fetch this week's data, store snapshots and write commentary drafts for review."

    def add_arguments(self, parser):
        parser.add_argument("--suburb", action="append", help="Limit to these SAL names")

    def handle(self, *args, **opts):
        settings = get_settings()
        qs = Suburb.objects.all()
        if opts["suburb"]:
            qs = qs.filter(name__in=opts["suburb"])
        if not qs.exists():
            raise CommandError("No suburbs. Run `manage.py seed_sandbox` first.")

        mode = "SANDBOX (free)" if settings.is_sandbox else "LIVE (billed)"
        llm = settings.anthropic_model if settings.anthropic_api_key else "template (no LLM key)"
        self.stdout.write(f"Mode: {mode} | Commentary: {llm} | Suburbs: {qs.count()}")

        with MicroburbsClient(settings=settings) as client:
            run = run_pipeline(client, qs, settings)

        self.stdout.write(
            self.style.SUCCESS(
                f"Run {run.id}: {run.status}, {run.call_count} calls, {run.total_cost_cents}c"
            )
        )
