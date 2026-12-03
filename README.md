# Suburb Watch

Weekly suburb forecasts with honest uncertainty, built on the
[Microburbs API](https://www.microburbs.com.au/developers/api-docs).

Pick suburbs. Each week you get the growth forecast as a range (not a single number),
what a typical house costs to repay against local incomes, and a short written note.
An LLM drafts the note, a fact-checker rejects any number it made up, and a human
approves it before anyone sees it.

## How it fits together

```
Microburbs API ──► core (pure Python) ──► Django: snapshots + commentary drafts
                     │                         │            │
                     ▼                         ▼            ▼
              Jupyter notebook          Admin review   Ninja API ──► OpenAPI ──► TS types ──► Next.js
```

| Folder | What it is | Rule |
|---|---|---|
| `core/` | Microburbs client, parsing, analysis, LLM commentary, fact-check | No Django imports. Ever. |
| `notebooks/` | The published analysis | Imports `core`, so its numbers match the app's |
| `backend/` | Django + Django Ninja: models, admin, API, weekly command | Owns the database schema |
| `frontend/` | Next.js + TypeScript + Tailwind | Talks only to the API, through generated types |

## Quick start

Needs Python 3.12+, [uv](https://docs.astral.sh/uv/), Node 22, and Docker (for Postgres).

```bash
make setup                 # install Python and Node deps
cp .env.example .env       # defaults use the free sandbox key
make probe                 # 1. check the real API shapes (see below)
make db && make seed       # 2. Postgres + the nine sandbox suburbs
make weekly                # 3. fetch, analyse, draft commentary
cd backend && uv run python manage.py createsuperuser
make dev-backend           # http://localhost:8000/admin  and  /api/docs
make dev-frontend          # http://localhost:3000
```

Skip `make db` to use SQLite: just leave `DATABASE_URL` unset.

## Do this first: `make probe`

The docs confirm a few exact paths and one example response. Others are inferred from
the docs' endpoint names. `make probe` calls every endpoint the app uses, for all nine
sandbox suburbs, for free, saves the raw JSON to `data/probe/`, and tries to fetch the
OpenAPI spec.

Then:
1. Fix any failing path in `core/src/suburbwatch_core/endpoints.py` (they're all there).
2. Compare real field names with `core/src/suburbwatch_core/parsing.py` and tighten it.
3. Copy one real response per endpoint into `core/tests/fixtures/` and delete the
   `*.synthetic.json` files. Run `make test`.

## Things worth showing

- **Uncertainty first.** Forecasts are stored and served as low / most-likely / high.
- **Affordability with stated assumptions.** `core/analysis.py`. Margin over the cash
  rate is a setting (`LENDER_MARGIN_PP`), not a hidden constant. Rate sensitivity in bp.
- **LLM output is checked.** `core/factcheck.py` extracts every number from the draft
  and matches it to the supplied facts at the precision written ("$1.2m" vs 1,240,000).
  Unmatched numbers mark the draft `failed_check`; the admin refuses to approve it.
- **Human in the loop.** Commentary is invisible in the API until approved in the admin.
- **Cost tracking.** Every call's `x-cost-cents` header is stored per pipeline run.
- **End-to-end types.** `make gen-api` regenerates TypeScript types from the Django
  schemas. CI fails if either is stale.

## Tests

```bash
make test     # core: client, parsing, analysis, fact-check, commentary
              # backend: pipeline, quarantine, API visibility, admin approval, subscribe
make check    # lint + tests + schema/type drift check, as in CI
```

## Deploying

- **Backend:** `backend/Dockerfile` (build from repo root). Render or Railway paid tier
  avoids cold starts. Set `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`,
  `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `DATABASE_URL`.
- **Frontend:** Vercel, root `frontend/`, set `NEXT_PUBLIC_API_URL`.
- **Weekly job:** `.github/workflows/weekly.yml`, using repo secrets of the same names.

## Not built yet

- The real UI. `frontend/src/app/page.tsx` is a bare connection check. Screens come
  from Figma. Tokens go in `frontend/src/styles/tokens.css`.
- Klaviyo sync of subscribers and approved digests.
- GA4 + Microsoft Clarity.
- Map (MapLibre is installed) and charts (Observable Plot is installed).
