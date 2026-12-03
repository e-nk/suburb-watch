"""Endpoint path templates, in one place.

VERIFIED means the exact path appears in the Microburbs docs. Everything marked
UNVERIFIED is inferred from the docs' endpoint slugs and must be confirmed by running
`python -m suburbwatch_core.probe` (it saves raw responses and tries to download the
OpenAPI spec). Fix any wrong path here and nowhere else.
"""

from __future__ import annotations

# --- VERIFIED (exact path shown in Microburbs docs) ---
SUBURB_HERO_SUMMARY = "/v1/suburbs/{suburb}/hero/summary"
SUBURB_FORECAST_SALE = "/v1/suburbs/{suburb}/forecast/sale"
PROPERTY_PROFILE = "/v1/properties/{gnaf_id}/profile"
GEOCODE_SUBURB = "/v1/geocode/suburb"  # ?q=free text -> data[].area_name
ENDPOINT_SEARCH = "/v1/endpoints/search"  # ?q=..., free, no key
SUBURB_MEDIAN_SALE_PRICE = "/v1/suburbs/{suburb}/market/median-sale-price"
ECONOMICS_CASH_RATE = "/v1/economics/cash-rate"
SUBURB_DEMOGRAPHICS_INCOME = "/v1/suburbs/{suburb}/demographics/income"

# --- UNVERIFIED (inferred from doc slugs; confirm with the probe) ---
ECONOMICS_CPI = "/v1/economics/cpi"

# Candidate locations for the OpenAPI document; the probe tries each.
OPENAPI_CANDIDATES = (
    "/openapi.json",
    "/v1/openapi.json",
    "/docs/openapi.json",
)

# --- Time series (VERIFIED against the sandbox, Dec 2026) ---
SUBURB_PRICE_SERIES = "/v1/suburbs/{suburb}/market/median-sale-price-series"
SUBURB_RENT_SERIES = "/v1/suburbs/{suburb}/market/median-rent-series"
CASH_RATE_SERIES = "/v1/economics/cash-rate/series"
CPI_QUARTERLY = "/v1/economics/cpi"
