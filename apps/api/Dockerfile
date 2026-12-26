# syntax=docker/dockerfile:1
# Miandar Khedmat API — multi-stage build (Phase 1).
# Build context is the REPO ROOT (npm workspaces):
#   docker build -f apps/api/Dockerfile .
# Final stage runs as the unprivileged `node` user.

FROM node:22-bookworm-slim AS build
WORKDIR /app

# Install all workspace deps first (better layer caching)
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

# Build shared -> api, then prune devDependencies
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @miandar/shared \
 && npm run build -w @miandar/api \
 && npm prune --omit=dev

FROM node:22-bookworm-slim AS run
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/drizzle ./apps/api/drizzle
COPY --from=build /app/packages/shared ./packages/shared

# Media volumes are mounted by Compose; create mountpoints owned by node
RUN mkdir -p /data/media-public /data/media-private \
 && chown -R node:node /data

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/api/dist/server.js"]
