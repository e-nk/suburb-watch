"""Resend backend: what we send to the API, and what happens when it says no."""

import json

import httpx
import pytest
from django.core.mail import EmailMultiAlternatives

from watch.mail import RESEND_URL, ResendBackend, ResendError
from watch.tests.test_digest import _subscribe


def fake_resend(status=200):
    """An httpx transport that records requests instead of using the network."""
    seen = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(status, json={"id": "fake-id"} if status < 300 else {"message": "no"})

    return httpx.MockTransport(handle), seen


def test_sends_text_html_and_key():
    transport, seen = fake_resend()
    backend = ResendBackend(api_key="re_test", transport=transport)
    msg = EmailMultiAlternatives(
        "Bondi this week", "plain body", "Suburb Watch <digest@updates.genar.app>", ["a@b.com"]
    )
    msg.attach_alternative("<p>html body</p>", "text/html")
    assert backend.send_messages([msg]) == 1
    req = seen[0]
    assert str(req.url) == RESEND_URL
    assert req.headers["Authorization"] == "Bearer re_test"
    body = json.loads(req.content)
    assert body == {
        "from": "Suburb Watch <digest@updates.genar.app>",
        "to": ["a@b.com"],
        "subject": "Bondi this week",
        "text": "plain body",
        "html": "<p>html body</p>",
    }


def test_refusal_raises():
    transport, _ = fake_resend(status=403)  # e.g. sender domain not verified
    backend = ResendBackend(api_key="re_bad", transport=transport)
    with pytest.raises(ResendError, match="403"):
        backend.send_messages([EmailMultiAlternatives("s", "b", "f@x.com", ["t@x.com"])])


def test_welcome_goes_through_resend(watcher, settings):
    """The whole path: subscribe -> send_welcome -> Django mail -> Resend backend."""
    transport, seen = fake_resend()
    settings.MAILERS = {
        "default": {
            "BACKEND": "watch.mail.ResendBackend",
            "OPTIONS": {"api_key": "re_test", "transport": transport},
        }
    }
    settings.EMAIL_DELIVERS = True

    r = _subscribe("resend@example.com", ["Bondi"])
    assert r.json()["email_sent"] is True
    assert json.loads(seen[0].content)["subject"] == "You're subscribed: Bondi every Monday"
