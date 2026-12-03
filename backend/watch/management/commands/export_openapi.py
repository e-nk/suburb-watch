import json
from pathlib import Path

from django.core.management.base import BaseCommand

from watch.api import api


class Command(BaseCommand):
    help = "Write the OpenAPI schema to openapi.json (the frontend generates its types from it)."

    def add_arguments(self, parser):
        parser.add_argument("--out", default="openapi.json")

    def handle(self, *args, **opts):
        out = Path(opts["out"])
        out.write_text(json.dumps(api.get_openapi_schema(), indent=2) + "\n")
        self.stdout.write(self.style.SUCCESS(f"Wrote {out.resolve()}"))
