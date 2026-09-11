# ============================================================
# Dockerfile — React Frontend (Node 22 + pnpm)
# Build context : BCEF/ (racine du projet)
#
# Stages :
#   base    → Node 22 Alpine + pnpm
#   dev     → Vite dev server (HMR activé, port 5173)
#   build   → Compile les assets React
#   prod    → Nginx Alpine : fichiers statiques + proxy API
# ============================================================

# ─────────────────────────────────────────────────────────────
# Stage 1 : Base — Node 22 + pnpm
# ─────────────────────────────────────────────────────────────
FROM node:22-alpine AS base

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# ─────────────────────────────────────────────────────────────
# Stage 2 : Dev — Vite Hot Module Replacement
# ─────────────────────────────────────────────────────────────
FROM base AS dev

# Pré-installation des dépendances (layer cache Docker)
# Le source code est monté en volume depuis le host
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

EXPOSE 5173
CMD ["pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"]

# ─────────────────────────────────────────────────────────────
# Stage 3 : Build — Compilation des assets de production
# ─────────────────────────────────────────────────────────────
FROM base AS build

COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Code source complet
COPY frontend/ .

# Build production
RUN pnpm build

# ─────────────────────────────────────────────────────────────
# Stage 4 : Prod — Nginx : static React + proxy API Laravel
# ─────────────────────────────────────────────────────────────
FROM nginx:alpine AS prod

# Fichiers React compilés
COPY --from=build /app/dist /usr/share/nginx/html

# Config Nginx prod (proxy API + SPA fallback + cache)
COPY docker/nginx/prod.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
