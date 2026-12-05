# Suburb Watch

**Looking to buy, sell or invest in a suburb?** Suburb Watch shows where its prices have been,
where they're heading, and what it takes to buy, then sends a short email every Monday when
something moves.

![Suburb Watch link preview: "Looking to buy in Bondi?"](docs/card.png)

> **About the data.** Suburb Watch runs only on the Microburbs API's free sandbox, which
> serves Microburbs' **nine test suburbs**: Belmont North (NSW), Bondi (NSW), St Kilda (VIC),
> Fortitude Valley (QLD), Subiaco (WA), Unley (SA), Sandy Bay (TAS), Kambah (ACT) and
> Nightcliff (NT). It isn't a public product. The deployed site is a private preview behind an
> access code, because Microburbs' API terms keep their data, and especially their test data,
> out of public view. [How it follows the terms](#following-the-microburbs-api-terms).

## Why this exists

I built Suburb Watch for my application to Microburbs' **Digital Startup Generalist** role. It
shows how I work with an API end to end: reading the docs, probing the real responses, parsing
them strictly, and turning them into a product people would actually use. It also shows the
mix the role asks for: product thinking, UX, email, data analysis and careful use of LLMs.

| From the job description | Where it shows up here |
|---|---|
| Enhance user interfaces and the overall user experience | A design system in `frontend/src/styles/tokens.css` (colours checked for contrast). A hand-built SVG chart with a draggable, keyboard-accessible "time capsule". A phone layout, loading skeletons, and error and not-found pages. |
| Understand customer needs | Six audiences (first-home buyers, buyers, investors, sellers, homeowners, buyers' agents). Each gets its own answer first and its own panel order, from one dataset: `frontend/src/lib/audience.ts`. |
| Marketing strategies; content for email and social | The "Looking to … in …?" landing page. A weekly digest and a welcome email (`backend/watch/templates/watch/`). Link preview cards for social and chat apps. |
| Authoritative commentary on the Australian market | Prices in real terms (CPI-adjusted). The fall from peak, and whether it has recovered. Rent against mortgage. Weekly notes that are fact-checked and approved by a person before anyone sees them. |
| Analytics to prioritise growth | A Jupyter and pandas analysis (`notebooks/analysis.ipynb`). The cost of every API call tracked per pipeline run. |
| Sophisticated use of LLMs | `core/factcheck.py` rejects any LLM draft containing a number that isn't in the supplied facts. Off by default (see the terms below). |
| UX design, Figma, graphic design, front end | Screens designed in Figma first. The logo and icon set. Next.js 16, React and Tailwind. |
| Python, pandas, Jupyter, SQL | A pure-Python `core` package. Django with Postgres. Pandas for the time series. The notebook. |
| Klaviyo | Not connected. Email goes through Resend. `Subscriber.klaviyo_synced_at` is in place for syncing contacts to Klaviyo later. |
| Interest in economics and real estate | The RBA cash rate, CPI, rental yield, mortgage carry, the drawdown on the same chart as rate cycles. |
| Project management | Built in stages with CI on every push. A scheduled weekly job. Production checks that refuse unsafe settings. |

Not used here: Microsoft Clarity, Google Analytics, Webflow, Memberstack and JIRA. Session
recording tools like Clarity would capture pages showing Microburbs data and send them to a
third party, which the terms rule out.

## What it does

- **Pick what you're doing and where.** "Looking to *invest* in *Bondi*?" The page opens with
  the answer to that person's question. An investor sees rent against mortgage. A first-home
  buyer sees the deposit and income needed. A seller sees how far prices sit from the high.
- **The suburb over time.** Fourteen years of median prices on the same axis as the RBA cash
  rate, with rate-rise periods shaded. Toggle sale prices or after inflation, houses or units.
- **The time capsule.** Drag back to any month: what the typical home cost then, what it's worth
  now, growth each year before and after inflation, and the worst fall along the way.
- **The forecast as a range.** Low, likely and high for the next 12 months. Never one number.
- **A Monday email.** Price, forecast and its change since last week, and any rate move. The
  first one arrives the moment you sign up. One-click unsubscribe deletes your details.
- **Evidence, not advice.** It never says when to buy or sell. Every number comes with how it
  was worked out.

## Following the Microburbs API terms

| Clause | What it asks | What Suburb Watch does |
|---|---|---|
| 9.2 | Test data isn't shown to end users or used in production | The site is a private preview behind an access code, for review only |
| 2.2, 6.1 | Data only behind authentication; never indexable | Access code on every page (`frontend/src/proxy.ts`). `robots.txt` blocks all crawlers, AI crawlers included. `noindex` on every page |
| 3.7 | No open route for scraping | Every data endpoint needs a key only the Next.js server holds (`backend/watch/security.py`). API docs are off in production |
| 2.3 | Attribution with a link, on every view of the data | "Data: Microburbs" under every chart, in the method note, the footer and every email |
| 6.3 | Store data for 30 days at most | `prune_data` runs after each weekly job and deletes anything older |
| 3.6 | A privacy policy | `/privacy`, in plain words |
| 2.2 | No redistribution to third parties | Link previews carry no data. LLM commentary is off unless `ANTHROPIC_API_KEY` is set, and stays off until Microburbs agrees |

What a real launch would still need: a commercial key with an agreed purpose, per-person
accounts rather than one shared code, and agreement on sending numbers to an LLM.

## How it fits together

```mermaid
flowchart LR
    MB[Microburbs API<br/>sandbox] -->|weekly, keyed| CORE[core<br/>pure Python:<br/>client, strict parsing,<br/>analysis, fact-check]
    CORE --> DJ[Django + Postgres<br/>Railway]
    GHA[GitHub Actions<br/>every Monday] -->|run_weekly · refresh_series<br/>send_digest · prune_data| DJ
    DJ -->|Ninja API<br/>X-Api-Key| NEXT[Next.js server<br/>Vercel]
    NEXT -->|access code| USER[Browser]
    DJ -->|HTTPS API| RESEND[Resend] --> INBOX[Inbox]
    DJ -. OpenAPI .-> TYPES[TypeScript types] -.-> NEXT
```

| Folder | What it is | Rule |
|---|---|---|
| `core/` | Microburbs client, strict parsers, analysis, commentary, fact-check | No Django imports. The notebook and the app share it, so their numbers match |
| `backend/` | Django + Django Ninja: models, admin, API, weekly commands, email | Owns the database |
| `frontend/` | Next.js 16 + TypeScript + Tailwind v4 | Reads data only through the generated, typed API client |
| `notebooks/` | The analysis notebook | Imports `core` |

## Decisions worth a look

- **One parsing path.** Raw API payloads are stored as returned and parsed on read by strict
  parsers that fail loudly. Units are converted in one place (`core/parsing.py`), after an early
  bug read fractions as percentages.
- **Real terms are a first-class view.** Prices deflate by headline CPI. Bondi's 2022 fall
  recovered in sale prices but not after inflation, and the chart shows both.
- **Typed end to end.** Django schemas generate `openapi.json`, which generates TypeScript types.
  CI fails if either drifts.
- **Honest numbers in the UI.** The forecast is a range. Every assumption (20% deposit, 30-year
  loan, repayments at 30% of income) sits next to the number it produces.
- **Email that degrades safely.** Resend's HTTPS API, because Railway blocks SMTP on its
  smaller plans. A 10-second limit on every send. One bounced address can't stop the Monday run.
  The site never says "check your inbox" unless an email really went.
- **Accessibility.** Text contrast checked against WCAG. Native selects for the "Looking to"
  sentence. The chart's time capsule is a keyboard slider. Motion respects reduced-motion settings.

## Run it locally

Needs Python 3.12+, [uv](https://docs.astral.sh/uv/), Node 22 and Docker (for Postgres).

```bash
make setup                 # Python and Node dependencies
cp .env.example .env       # the sandbox key "test" is already set
make db && make seed       # Postgres, plus the nine test suburbs
make weekly                # fetch, analyse, draft commentary
cd backend && uv run python manage.py refresh_series && cd ..
make dev-backend           # http://localhost:8000/admin
make dev-frontend          # http://localhost:3000
```

Locally there's no access code, no API key and no real email: emails print to the terminal.

## Tests

```bash
make fix      # ruff: fix imports, then format
make check    # lint, 79 Python tests, TypeScript typecheck, schema drift
```

Core tests pin the maths to real Bondi values: growth each year, the drawdown and whether it
recovered after inflation, smoothed yield, the time capsule. Backend tests cover the pipeline,
the API and its key, the digest and email paths, unsubscribing and the 30-day purge.

## Deploy

| Where | What | Settings |
|---|---|---|
| Railway | `Dockerfile` (migrates on start) plus Postgres, Singapore region | `DATABASE_URL`, `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, `DJANGO_ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `CORS_ALLOWED_ORIGINS`, `SITE_URL`, `MICROBURBS_API_KEY`, `FRONTEND_API_KEY`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL` |
| Vercel | `frontend/`, functions in Singapore (`sin1`) | `NEXT_PUBLIC_API_URL`, `FRONTEND_API_KEY` (same value as Railway), `ACCESS_CODE`, `CONTACT_EMAIL` |
| GitHub Actions | `weekly.yml`, Mondays 5:17am Sydney | `DATABASE_URL` (public URL), `DJANGO_SECRET_KEY`, `SITE_URL`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL` |

Production refuses to start without `DATABASE_URL`, so data can never land on a host's
temporary disk.
