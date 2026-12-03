# Build from the repo root:  docker build -f backend/Dockerfile -t suburbwatch-api .
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY core core
COPY backend backend
RUN uv sync --frozen --no-dev --package suburbwatch-backend

WORKDIR /app/backend
ENV PATH="/app/.venv/bin:$PATH" DJANGO_DEBUG=false
RUN DJANGO_SECRET_KEY=build-only python manage.py collectstatic --noinput

EXPOSE 8000
CMD ["sh", "-c", "python manage.py migrate --noinput && gunicorn config.wsgi --bind 0.0.0.0:${PORT:-8000} --workers 2"]
