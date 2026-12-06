# syntax=docker/dockerfile:1
#
# ТАЛ — one image: the Next.js standalone server (docs/01 §7). Multi-stage,
# non-root, SQLite on the /data volume. Build: `docker build -t tal-storefront .`

ARG NODE_IMAGE=node:22.23.5-bookworm-slim

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

# Dependencies (cached while the lockfile is unchanged)
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
COPY patches ./patches
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile

# Build
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Runtime: only the standalone folder, as an unprivileged user
FROM ${NODE_IMAGE} AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_URL=file:/data/tal.db
WORKDIR /app
RUN groupadd --system --gid 1001 tal \
 && useradd --system --uid 1001 --gid tal --home-dir /app --shell /usr/sbin/nologin tal \
 && mkdir -p /data \
 && chown tal:tal /data
COPY --from=build --chown=tal:tal /app/.next/standalone ./
USER tal
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]
