from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand

from watch.digest import build_digest, render_digest
from watch.models import Subscriber


class Command(BaseCommand):
    help = "Send this week's digest to every subscriber who watches at least one suburb."

    def add_arguments(self, parser):
        parser.add_argument("--email", help="Only this subscriber")
        parser.add_argument("--dry-run", action="store_true", help="Build, but do not send")

    def handle(self, *args, **opts):
        subs = Subscriber.objects.prefetch_related("suburbs")
        if opts["email"]:
            subs = subs.filter(email=opts["email"].lower())
        sent = skipped = 0
        for sub in subs:
            ctx = build_digest(sub)
            if ctx is None:
                skipped += 1
                continue
            subject, text, html = render_digest(ctx)
            if not opts["dry_run"]:
                send_mail(
                    subject, text, settings.DEFAULT_FROM_EMAIL, [sub.email], html_message=html
                )
            sent += 1
            self.stdout.write(f"{'built' if opts['dry_run'] else 'sent '}  {sub.email}  {subject}")
        self.stdout.write(self.style.SUCCESS(f"{sent} digests, {skipped} skipped (no suburbs)"))
