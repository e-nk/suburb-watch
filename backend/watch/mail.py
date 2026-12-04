"""Email through Resend's HTTPS API.

Railway blocks outbound SMTP (ports 25, 465, 587) on Trial and Hobby plans, but HTTPS is
open everywhere. So production sends with one POST per email to api.resend.com instead of
Django's SMTP backend. Everything above this file (send_mail, the digest, the welcome email)
is unchanged: Django hands each message here.
"""

from __future__ import annotations

import httpx
from django.core.mail.backends.base import BaseEmailBackend

RESEND_URL = "https://api.resend.com/emails"


class ResendError(Exception):
    """Resend refused the email: bad key, unverified sender domain, or a limit hit."""


class ResendBackend(BaseEmailBackend):
    def __init__(self, *, api_key: str, timeout: float = 10.0, transport=None, **kwargs):
        # alias and anything unknown go to Django, which reports bad OPTIONS for us.
        super().__init__(**kwargs)
        self.api_key = api_key
        self.timeout = timeout  # a slow API must not hang a visitor's subscribe request
        self.transport = transport  # tests pass a fake; production uses the real network

    def send_messages(self, email_messages) -> int:
        sent = 0
        headers = {"Authorization": f"Bearer {self.api_key}"}
        with httpx.Client(timeout=self.timeout, headers=headers, transport=self.transport) as http:
            for message in email_messages:
                r = http.post(RESEND_URL, json=payload(message))
                if r.status_code >= 300:
                    raise ResendError(f"Resend refused the email ({r.status_code}): {r.text[:300]}")
                sent += 1
        return sent


def payload(message) -> dict:
    """Django EmailMessage -> Resend's JSON. HTML comes from the message's alternatives."""
    body: dict = {
        "from": message.from_email,
        "to": list(message.to),
        "subject": message.subject,
        "text": message.body,
    }
    for field in ("cc", "bcc", "reply_to"):
        if getattr(message, field, None):
            body[field] = list(getattr(message, field))
    for content, mimetype in getattr(message, "alternatives", []):
        if mimetype == "text/html":
            body["html"] = content
    return body
