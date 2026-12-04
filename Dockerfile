# Backend image: Django API + admin, served by gunicorn. Railway and Render both build this.
# Built from the repo root because the backend depends on the `core` workspace package.
FROM python:3.13-slim

# uv, pinned, copied in from its official image (no pip install step).
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

# Dependencies first, code second: editing code doesn't re-download every package.
COPY pyproject.toml uv.lock ./
COPY core/pyproject.toml core/pyproject.toml
COPY backend/pyproject.toml backend/pyproject.toml
RUN mkdir -p core/src/suburbwatch_core && touch core/src/suburbwatch_core/__init__.py \
    && uv sync --frozen --no-dev --package suburbwatch-backend --no-install-workspace

COPY core core
COPY backend backend
RUN uv sync --frozen --no-dev --package suburbwatch-backend

WORKDIR /app/backend
# Admin CSS and JS, served by WhiteNoise. Throwaway build-time values: the real ones come at runtime.
# collectstatic never touches the database; the sqlite URL only satisfies the settings check.
RUN DJANGO_DEBUG=false DJANGO_SECRET_KEY=build-only DATABASE_URL=sqlite:////tmp/build.db \
    python manage.py collectstatic --noinput

# Migrate on every start (safe: Django skips applied migrations), then serve.
# The platform sets PORT; 8000 when run by hand.
CMD ["sh", "-c", "python manage.py migrate --noinput && gunicorn config.wsgi --bind 0.0.0.0:${PORT:-8000} --workers 2 --timeout 60 --access-logfile -"]
