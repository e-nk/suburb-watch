"""Thin, honest HTTP client for the Microburbs API.

Every call records its path, status, latency and the `x-cost-cents` header, so a
pipeline run can report exactly what it cost. 404 with `available: false` is a normal
"no data" answer (not billed) and is returned, not raised.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import quote

import httpx

from . import endpoints
from .config import Settings, get_settings

RETRY_STATUSES = {429, 500, 502, 503, 504}


class MicroburbsError(RuntimeError):
    def __init__(self, status: int, path: str, body: Any):
        super().__init__(f"Microburbs {status} on {path}: {body}")
        self.status = status
        self.path = path
        self.body = body


@dataclass
class CallRecord:
    path: str
    status: int
    cost_cents: float
    elapsed_ms: int


@dataclass
class ApiResponse:
    path: str
    status: int
    data: Any
    available: bool
    cost_cents: float
    raw: dict[str, Any]


@dataclass
class MicroburbsClient:
    settings: Settings = field(default_factory=get_settings)
    timeout: float = 20.0
    max_retries: int = 3
    transport: httpx.BaseTransport | None = None  # injectable for tests
    calls: list[CallRecord] = field(default_factory=list)

    def __post_init__(self) -> None:
        self._http = httpx.Client(
            base_url=self.settings.microburbs_base_url,
            headers={
                "Authorization": f"Bearer {self.settings.microburbs_api_key}",
                "Accept": "application/json",
                "User-Agent": "suburb-watch/0.1",
            },
            timeout=self.timeout,
            transport=self.transport,
        )

    # ---- low level -------------------------------------------------------
    def get(self, path: str, params: dict[str, Any] | None = None) -> ApiResponse:
        attempt = 0
        while True:
            started = time.perf_counter()
            resp = self._http.get(path, params=params)
            elapsed = int((time.perf_counter() - started) * 1000)
            cost = _parse_cost(resp.headers.get("x-cost-cents"))
            self.calls.append(CallRecord(path, resp.status_code, cost, elapsed))

            if resp.status_code in RETRY_STATUSES and attempt < self.max_retries:
                attempt += 1
                time.sleep(min(2**attempt * 0.5, 8))
                continue
            break

        body = _safe_json(resp)
        if resp.status_code == 404 and isinstance(body, dict) and body.get("available") is False:
            return ApiResponse(path, 404, None, False, cost, body)
        if resp.status_code >= 400:
            raise MicroburbsError(resp.status_code, path, body)
        data = body.get("data") if isinstance(body, dict) else body
        return ApiResponse(path, resp.status_code, data, True, cost, body or {})

    @property
    def total_cost_cents(self) -> float:
        return round(sum(c.cost_cents for c in self.calls), 4)

    def close(self) -> None:
        self._http.close()

    def __enter__(self) -> MicroburbsClient:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    # ---- typed helpers ---------------------------------------------------
    def suburb_summary(self, suburb: str) -> ApiResponse:
        return self.get(endpoints.SUBURB_HERO_SUMMARY.format(suburb=_seg(suburb)))

    def suburb_forecast_sale(self, suburb: str) -> ApiResponse:
        return self.get(endpoints.SUBURB_FORECAST_SALE.format(suburb=_seg(suburb)))

    def suburb_median_sale_price(self, suburb: str) -> ApiResponse:
        return self.get(endpoints.SUBURB_MEDIAN_SALE_PRICE.format(suburb=_seg(suburb)))

    def suburb_household_income(self, suburb: str) -> ApiResponse:
        return self.get(endpoints.SUBURB_DEMOGRAPHICS_INCOME.format(suburb=_seg(suburb)))

    def cash_rate(self) -> ApiResponse:
        return self.get(endpoints.ECONOMICS_CASH_RATE)

    def property_profile(self, gnaf_id: str) -> ApiResponse:
        return self.get(endpoints.PROPERTY_PROFILE.format(gnaf_id=_seg(gnaf_id)))

    def geocode_suburb(self, text: str) -> ApiResponse:
        return self.get(endpoints.GEOCODE_SUBURB, params={"q": text})


def _seg(value: str) -> str:
    """URL-encode one path segment. 'St Kilda (Vic.)' -> 'St%20Kilda%20%28Vic.%29'."""
    return quote(value, safe="")


def _parse_cost(value: str | None) -> float:
    try:
        return float(value) if value is not None else 0.0
    except ValueError:
        return 0.0


def _safe_json(resp: httpx.Response) -> Any:
    try:
        return resp.json()
    except ValueError:
        return {"text": resp.text[:500]}
