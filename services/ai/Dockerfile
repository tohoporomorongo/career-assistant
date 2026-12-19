FROM python:3.13-slim AS base
WORKDIR /app/services/ai

FROM base AS build
COPY pyproject.toml uv.lock ./
RUN pip install --no-cache-dir uv==0.13.16 && uv sync --locked --no-dev --no-cache

FROM base AS runtime
ENV PATH="/app/services/ai/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1
COPY --from=build /app/services/ai/.venv .venv
COPY --chown=10001:10001 app app
USER 10001:10001
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
