"""Public JSON API. Ninja generates the OpenAPI schema the frontend's types come from."""

from datetime import date

from django.conf import settings
from django.db import transaction
from django.db.models import Exists, OuterRef
from django.shortcuts import get_object_or_404
from ninja import NinjaAPI, Schema, Status
from ninja.errors import HttpError
from pydantic import EmailStr, Field

from .digest import send_welcome
from .digest_api import router as digest_router
from .models import Commentary, PipelineRun, Snapshot, Subscriber, Suburb, SuburbSeries
from .security import FrontendKey
from .timeline_api import router as timeline_router

api = NinjaAPI(
    title="Suburb Watch API",
    version="0.1.0",
    description="Weekly suburb forecasts, affordability and reviewed commentary.",
    auth=FrontendKey(),
    docs_url="/docs" if settings.DEBUG else None,
)
api.add_router("", timeline_router)
api.add_router("", digest_router)


# ---------- schemas ----------
class Band(Schema):
    low: float
    mid: float
    high: float


class SuburbOut(Schema):
    name: str
    state_abbr: str
    postcode: str
    lat: float | None
    lng: float | None
    population: int | None
    # True once refresh_series has stored a price history, so the suburb has a timeline page.
    has_timeline: bool = False


class CommentaryOut(Schema):
    headline: str
    body: str
    model: str


class SnapshotOut(Schema):
    week: date
    house_growth: Band | None
    unit_growth: Band | None
    median_price_house: float | None
    cash_rate_pct: float | None
    affordability_ratio: float | None
    commentary: CommentaryOut | None = Field(
        None, description="Only present once a human has approved it"
    )


class SuburbDetailOut(Schema):
    suburb: SuburbOut
    latest: SnapshotOut | None
    history: list[SnapshotOut]


class SubscribeIn(Schema):
    email: EmailStr
    suburbs: list[str] = Field(..., min_length=1, max_length=10)


class SubscribeOut(Schema):
    email: str
    suburbs: list[str]
    created: bool
    # Suburbs this request added (empty if they were all watched already).
    added: list[str] = []
    # True when the first email went out just now.
    email_sent: bool = False


class RunOut(Schema):
    id: int
    status: str
    started_at: str
    call_count: int
    total_cost_cents: float


# ---------- helpers ----------
def _band(low, mid, high) -> Band | None:
    return Band(low=low, mid=mid, high=high) if None not in (low, mid, high) else None


def _snapshot_out(s: Snapshot) -> SnapshotOut:
    c = getattr(s, "commentary", None)
    approved = c if c is not None and c.status == Commentary.Status.APPROVED else None
    return SnapshotOut(
        week=s.week,
        house_growth=_band(s.house_growth_low, s.house_growth_mid, s.house_growth_high),
        unit_growth=_band(s.unit_growth_low, s.unit_growth_mid, s.unit_growth_high),
        median_price_house=s.median_price_house,
        cash_rate_pct=s.cash_rate_pct,
        affordability_ratio=s.affordability_ratio,
        commentary=(
            CommentaryOut(headline=approved.headline, body=approved.body, model=approved.model)
            if approved
            else None
        ),
    )


# ---------- routes ----------
@api.get("/suburbs", response=list[SuburbOut], tags=["suburbs"])
def list_suburbs(request):
    has_prices = SuburbSeries.objects.filter(suburb=OuterRef("pk"), metric="price")
    return Suburb.objects.annotate(has_timeline=Exists(has_prices)).order_by("name")


@api.get("/suburbs/{name}", response=SuburbDetailOut, tags=["suburbs"])
def suburb_detail(request, name: str, weeks: int = 12):
    suburb = get_object_or_404(Suburb, name=name)
    snaps = list(
        suburb.snapshots.select_related("commentary").order_by("-week")[: max(1, min(weeks, 52))]
    )
    history = [_snapshot_out(s) for s in snaps]
    return SuburbDetailOut(suburb=suburb, latest=history[0] if history else None, history=history)


@api.post(
    "/subscribe",
    response={201: SubscribeOut, 200: SubscribeOut},
    tags=["subscribers"],
    auth=None,  # called from the visitor's browser; returns no Microburbs data
)
def subscribe(request, payload: SubscribeIn):
    found = list(Suburb.objects.filter(name__in=payload.suburbs))
    missing = sorted(set(payload.suburbs) - {s.name for s in found})
    if missing:
        raise HttpError(422, f"Unknown suburbs: {', '.join(missing)}")
    with transaction.atomic():
        sub, created = Subscriber.objects.get_or_create(email=payload.email.lower())
        already = set(sub.suburbs.values_list("name", flat=True))
        # Add, never replace: watching a second suburb must not drop the first.
        sub.suburbs.add(*found)
    added = sorted(s.name for s in found if s.name not in already)
    # Saved first, emailed second: the email goes out after the commit, so a slow or
    # failing mail server can't roll the subscription back.
    sent = send_welcome(sub, added, first=created) if added else False
    out = SubscribeOut(
        email=sub.email,
        suburbs=sorted(sub.suburbs.values_list("name", flat=True)),
        created=created,
        added=added,
        email_sent=sent,
    )
    return Status(201 if created else 200, out)


@api.get("/runs/latest", response=RunOut, tags=["ops"])
def latest_run(request):
    run = PipelineRun.objects.first()
    if run is None:
        raise HttpError(404, "No pipeline runs yet")
    return RunOut(
        id=run.id,
        status=run.status,
        started_at=run.started_at.isoformat(),
        call_count=run.call_count,
        total_cost_cents=float(run.total_cost_cents),
    )
