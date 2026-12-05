"""With FRONTEND_API_KEY set, data routes need it; visitor routes don't."""

import pytest
from django.test import Client as DjangoClient

pytestmark = pytest.mark.django_db

KEY = "k" * 40


@pytest.fixture
def locked(settings, watcher):
    settings.FRONTEND_API_KEY = KEY
    return watcher


@pytest.mark.parametrize(
    "path", ["/api/suburbs", "/api/suburbs/Bondi", "/api/suburbs/Bondi/timeline"]
)
def test_data_routes_need_the_key(locked, path):
    http = DjangoClient()
    assert http.get(path).status_code == 401  # no key
    assert http.get(path, headers={"X-Api-Key": "wrong"}).status_code == 401
    assert http.get(path, headers={"X-Api-Key": KEY}).status_code == 200


def test_visitor_routes_stay_open(locked):
    http = DjangoClient()
    r = http.post(
        "/api/subscribe",
        {"email": "open@example.com", "suburbs": ["Bondi"]},
        content_type="application/json",
    )
    assert r.status_code == 201
    assert (
        http.post(
            "/api/unsubscribe", {"token": "nope"}, content_type="application/json"
        ).status_code
        == 400
    )
    assert http.get("/healthz").status_code == 200
