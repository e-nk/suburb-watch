from django.core.management.base import BaseCommand
from suburbwatch_core.sandbox import SANDBOX_SUBURBS

from watch.models import Suburb


class Command(BaseCommand):
    help = "Create the nine Microburbs sandbox suburbs."

    def handle(self, *args, **opts):
        for s in SANDBOX_SUBURBS:
            _, created = Suburb.objects.update_or_create(
                name=s.name,
                defaults={"state_abbr": s.state_abbr, "sample_gnaf_id": s.sample_gnaf_id or ""},
            )
            self.stdout.write(f"{'created' if created else 'exists '}  {s.name}")
