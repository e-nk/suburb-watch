"""Run this first, on your own machine: `uv run python -m suburbwatch_core.probe`

It calls every endpoint the app relies on, for every sandbox suburb, with the free
`test` key, and saves the raw JSON to data/probe/. It also tries to download the
OpenAPI spec. Then compare the shapes with parsing.py and endpoints.py, fix anything
wrong, and copy one real response per endpoint into core/tests/fixtures/.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import httpx

from . import endpoints
from .client import MicroburbsClient, MicroburbsError
from .sandbox import SANDBOX_SUBURBS

OUT = Path("data/probe")


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    ok = failed = 0
    with MicroburbsClient() as client:
        for path in endpoints.OPENAPI_CANDIDATES:
            try:
                r = httpx.get(client.settings.microburbs_base_url + path, timeout=20)
                if r.status_code == 200 and r.headers.get("content-type", "").startswith(
                    "application/json"
                ):
                    (OUT / "openapi.json").write_text(r.text)
                    print(f"[ok]   OpenAPI spec saved from {path}")
                    break
            except httpx.HTTPError:
                pass
        else:
            print("[miss] OpenAPI spec not found at the guessed paths; find the link in the docs")

        jobs = [("economics_cash_rate", client.cash_rate)]
        for s in SANDBOX_SUBURBS:
            slug = (
                s.name.lower().replace(" ", "_").replace("(", "").replace(")", "").replace(".", "")
            )
            jobs += [
                (f"{slug}__summary", lambda n=s.name: client.suburb_summary(n)),
                (f"{slug}__forecast_sale", lambda n=s.name: client.suburb_forecast_sale(n)),
                (f"{slug}__median_sale_price", lambda n=s.name: client.suburb_median_sale_price(n)),
            ]
        for name, fn in jobs:
            try:
                resp = fn()
                (OUT / f"{name}.json").write_text(json.dumps(resp.raw, indent=2))
                print(f"[ok]   {name}  ({resp.status}, {resp.cost_cents}c)")
                ok += 1
            except MicroburbsError as exc:
                (OUT / f"{name}.error.json").write_text(json.dumps(exc.body, indent=2))
                print(f"[fail] {name}  ({exc.status}) -> check the path in endpoints.py")
                failed += 1
        print(f"\n{ok} ok, {failed} failed, total cost {client.total_cost_cents}c")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
