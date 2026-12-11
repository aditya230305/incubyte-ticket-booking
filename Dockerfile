FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM python:3.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DATABASE_PATH=/app/data/tickets.sqlite3 \
    SEED_DEMO_CATALOG=1 \
    HOSTNAME=0.0.0.0 \
    PORT=10000 \
    NODE_ENV=production
WORKDIR /app
COPY --from=frontend /usr/local/bin/node /usr/local/bin/node
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && groupadd --system app \
    && useradd --system --gid app app \
    && mkdir -p /app/data /app/web \
    && chown app:app /app/data /app/web
COPY backend/tickets ./tickets
COPY --from=frontend --chown=app:app /build/.next/standalone ./web
COPY --from=frontend --chown=app:app /build/.next/static ./web/.next/static
COPY --from=frontend --chown=app:app /build/public ./web/public
COPY backend/serve.py ./serve.py
USER app
EXPOSE 10000
CMD ["python", "serve.py"]
