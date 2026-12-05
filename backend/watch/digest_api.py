"""Digest preview (development) and one-click unsubscribe."""

from django.conf import settings
from django.http import HttpResponse
from ninja import Router, Schema
from ninja.errors import HttpError

from .digest import build_digest, render_digest, subscriber_from_token
from .models import Subscriber

router = Router(tags=["digest"])


class UnsubscribeIn(Schema):
    token: str


class UnsubscribeOut(Schema):
    email: str


@router.get("/digest/preview", include_in_schema=False, auth=None)  # own guard below
def preview(request, email: str):
    """The digest a subscriber would get this week, as HTML. Local development only."""
    if not (settings.DEBUG or request.user.is_staff):
        raise HttpError(404, "Not found")
    sub = Subscriber.objects.filter(email=email.lower()).first()
    ctx = build_digest(sub) if sub else None
    if ctx is None:
        raise HttpError(404, "No subscriber with watched suburbs for that email")
    return HttpResponse(render_digest(ctx)[2])


@router.post("/unsubscribe", response=UnsubscribeOut, auth=None)
def unsubscribe(request, payload: UnsubscribeIn):
    """Delete the subscriber entirely. One click, no login, as Australia's Spam Act expects."""
    sub = subscriber_from_token(payload.token)
    if sub is None:
        raise HttpError(400, "This unsubscribe link is invalid or has already been used")
    email = sub.email
    sub.delete()
    return UnsubscribeOut(email=email)
