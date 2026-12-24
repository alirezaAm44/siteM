# syntax=docker/dockerfile:1
# Miandar Khedmat web (Next.js standalone output) — Phase 1.
# Build context is the REPO ROOT:
#   docker build -f apps/web/Dockerfile .
# next.config.ts sets outputFileTracingRoot to the repo root, so the
# standalone tree mirrors the workspace layout (apps/web/server.js).

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# IMPORTANT: rewrites() destinations are baked into the build output
# (routes-manifest), so the API origin must be present AT BUILD TIME.
# In Compose the web service is reachable as http://api:4000.
ARG API_INTERNAL_URL=http://api:4000
ENV API_INTERNAL_URL=$API_INTERNAL_URL

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w @miandar/shared \
 && npm run build -w @miandar/web

FROM node:22-bookworm-slim AS run
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/web/server.js"]
