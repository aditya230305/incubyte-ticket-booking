FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY frontend/package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FRONTEND_DIRECTORY=/app/frontend \
    DATABASE_PATH=/app/data/tickets.sqlite3
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && groupadd --system app \
    && useradd --system --gid app app \
    && mkdir -p /app/data \
    && chown app:app /app/data
COPY backend/tickets ./tickets
COPY --from=frontend /build/dist ./frontend
USER app
EXPOSE 10000
CMD ["sh", "-c", "exec python -m uvicorn tickets.api:from_environment --factory --host 0.0.0.0 --port ${PORT:-10000}"]
