# nginx с готовым интерфейсом: React собирается здесь же, в первой стадии.
# Контекст сборки: корень репозитория (нужны папки frontend/ и docker/).

# ---------- сборка интерфейса ----------
FROM node:22-alpine AS frontend

# повторы при нестабильной сети
ENV npm_config_fetch_retries=5 \
    npm_config_fetch_retry_mintimeout=2000

WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci || npm install
COPY frontend/ ./
RUN npm run build

# ---------- nginx ----------
FROM nginx:1.27-alpine

COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker/nginx/app-locations.conf /etc/nginx/app-locations.conf
COPY --from=frontend /app/dist /usr/share/nginx/html