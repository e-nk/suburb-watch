.PHONY: setup db probe migrate seed weekly dev-backend dev-frontend gen-api test lint notebook check

setup:            ## install everything
	uv sync
	cd frontend && npm install

db:               ## start local Postgres (docker)
	docker compose up -d db

probe:            ## FIRST THING TO RUN: hit the sandbox, save raw JSON to data/probe/
	uv run python -m suburbwatch_core.probe

migrate:
	cd backend && uv run python manage.py migrate

seed: migrate     ## load the nine sandbox suburbs
	cd backend && uv run python manage.py seed_sandbox

weekly:           ## run the weekly pipeline (free with the sandbox key)
	cd backend && uv run python manage.py run_weekly

dev-backend:      ## Django on :8000  (admin at /admin, API docs at /api/docs)
	cd backend && uv run python manage.py runserver 8000

dev-frontend:     ## Next.js on :3000
	cd frontend && npm run dev

gen-api:          ## Django schema -> openapi.json -> TypeScript types
	cd backend && uv run python manage.py export_openapi --out openapi.json
	cd frontend && npm run gen:api

test:
	cd core && uv run pytest -q
	cd backend && uv run pytest -q

lint:
	uv run ruff check .
	uv run ruff format --check .
	cd frontend && npm run lint && npm run typecheck

notebook:         ## open Jupyter on the analysis notebook
	uv run jupyter lab notebooks/analysis.ipynb

check: lint test gen-api  ## everything CI runs
	git diff --exit-code backend/openapi.json frontend/src/lib/api/schema.d.ts

fix:
	uv run ruff check . --fix
	uv run ruff format .