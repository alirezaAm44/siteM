# DEPLOYMENT — Miandar Khedmat

Phase 0 defined the *strategy*. **Phase 1 implemented** `docker-compose.yml` (dev),
`docker-compose.prod.yml` (skeleton overrides), multi-stage `apps/api/Dockerfile` +
`apps/web/Dockerfile` (non-root), and `nginx/dev.conf`. Phase 8 hardens production and
runs the restore drill on the target VPS.

**Honest validation status (Phase 1):** Docker is unavailable in the Phase-1 build
sandbox, so `docker compose up` / image builds were **not executed there**. What WAS
verified: compose YAML parses (dev file, standard YAML parser; prod file uses the
Compose `!override` tag), both apps build and run directly under Node 22, migration
SQL executes on a real PostgreSQL engine (PGlite/WASM) in integration tests, and the
web→API health path works end-to-end. First `docker compose up --build` must be run on
a Docker-capable machine as the Phase-1 follow-up check (see PHASE_1_REPORT §E/H).

## 1. Target topology (single VPS, Docker Compose)

| Service | Image/source | Exposure | Notes |
|---|---|---|---|
| `nginx` | `nginx:stable-alpine` (pinned) | 80/443 host | TLS, reverse proxy `/`→web, `/api/`→api, `/media-public/`→volume (read-only), security headers, gzip/brotli, rate-limit zones |
| `web` | built from `apps/web` (multi-stage) | internal 3000 | Next.js standalone output, non-root user |
| `api` | built from `apps/api` | internal 4000 | Fastify; also serves authorised private-document downloads; only container mounting `media-private` read-write |
| `db` | `postgres:16-alpine` (pinned) | internal 5432 only | Named volume `pgdata`; no host port publish in prod |
| `redis` | `redis:7-alpine` | internal 6379 only | `--appendonly yes`; disposable (rate limits/cache) |

Volumes: `pgdata`, `media-public`, `media-private`, `certbot-conf`/`letsencrypt` (if Certbot on host), backup staging dir on host (not in a container).

## 2. Host requirements (provisional — OQ-06)

Ubuntu 24.04 LTS (or Debian 12), Docker Engine + Compose v2, ≥2 vCPU / 4 GB RAM
(PS: PDF/exports spike; 2 vCPU/8 GB recommended if export volume is expected),
≥40 GB disk (media grows; monitor), domain with A/AAAA → host, ports 80/443 open.
Swap recommended on minimum spec. No assumption of managed services.

## 3. Configuration

All config via host `.env` (never committed; `.env.example` is the template):
`NODE_ENV, DATABASE_URL, REDIS_URL, SESSION_SECRET` (signing/hashing pepper),
`COOKIE_*`, `MEDIA_ROOT_PUBLIC/PRIVATE`, `PUBLIC_BASE_URL`, `LOG_LEVEL`,
`TRUST_PROXY` (behind Nginx), mail settings for reset (Phase 2 decision),
`PAYMENTS_ENABLED=false` (R1), `MT_PROVIDER` (unset ⇒ auto-translate disabled).
Boot validates and fails fast on missing/invalid values (names only in errors).

## 4. Lifecycle

```bash
docker compose build
docker compose run --rm api npx prisma migrate deploy   # explicit, reviewed step
docker compose up -d
docker compose exec nginx nginx -t && curl -fsS localhost/health/ready   # via proxy in prod: https://<domain>/health/ready (allow-listed path only)
```

TLS: Certbot (webroot or standalone during first issuance — exact validated in
Phase 8) with auto-renew timer + `nginx -s reload` hook; HTTP→HTTPS redirect;
HSTS after TLS verified. Alternative (Caddy) considered and rejected in favour of
the brief's Nginx requirement.

## 5. Backup & restore (to be drill-tested Phase 8)

- Nightly `pg_dump -Fc` (custom format) + tar of `media-public`/`media-private`
  volumes (financial documents included), gzip/encrypt (age/gpg with a key kept
  *off* the VPS), retain 14 daily + 4 weekly proposed — client confirms (OQ-06).
- Off-site copy: pull to a second machine/object storage; a backup that lives only
  on the VPS does not protect against VPS loss.
- **Restore drill (mandatory in Phase 8, documented with timings):** fresh host →
  Compose up → restore `pg_restore` → restore volumes → `migrate deploy` (no-op if
  schema current) → smoke tests (health, login, one public page, one finance doc download with a scoped test user).
- DB upgrade path: `pg_upgrade`/dump-restore runbook noted; never in-place major jumps untested.

### Phase 7 tooling (scripts + drill procedure)

- `scripts/backup.sh` — `pg_dump -Fc` + media-volume tarball + manifest with
  sha256; refuses to run without `DATABASE_URL`/`pg_dump`; `--dry-run` prints
  the plan. Honours `BACKUP_DIR`, `MEDIA_PUBLIC_DIR`, `MEDIA_PRIVATE_DIR`.
- `scripts/restore.sh` — restore into an explicit `RESTORE_TARGET_URL` only,
  gated by `CONFIRM_RESTORE=miandar`; `--clean` additionally needs
  `RESTORE_CLEAN=1`; `--dry-run` prints the plan. Media tarballs are extracted
  into the volumes manually (paths recorded in the manifest).
- **Drill procedure (run on a Docker-capable host in Phase 8):** fresh host →
  `docker compose up -d db redis` → migrate → `pg_restore` dump into the DB →
  extract media tarball into volumes → `docker compose up -d` → smoke:
  `/health/ready`, admin login, one public campaign page, one finance document
  download as a scoped test user, plus row-count spot checks vs. the manifest.
- **Sandbox status:** scripts are syntax-checked and guard/dry-run tested in
  the Phase-7 sandbox; a real `pg_dump`/`pg_restore` round-trip has NOT been
  executed (no PostgreSQL tooling in the sandbox) and remains a Phase-8
  host-verification item together with the first `docker compose up`.

## 6. Updates & rollback

Pull/rebuild → backup first → `migrate deploy` → rolling recreate (`docker compose up -d`)
→ health + smoke checks. Rollback = previous images + pre-deploy backup restore if a
migration has run (migrations are forward-only; a *data* rollback restores the dump —
hence the pre-deploy backup is not optional). App-code rollback without schema change
is just redeploying the previous image tag (images tagged by git SHA).

## 7. Operations notes

Logs: `docker compose logs` → host logrotate/container `logging` limits (size+files)
to prevent disk fill; pino JSON from api. Monitoring R1: health endpoints + external
uptime check on the domain; documented upgrade path (Prometheus/Grafana or a hosted
checker) if the client wants it. Disk/memory alerts at 80% recommended (manual checklist
in Phase 8 runbook). Secrets rotation: DB password & session secret rotation procedure
documented Phase 8 (dual-secret window not needed for session secret — rotation logs
users out, acceptable and documented).

## 8. Environments

`development` — `docker-compose.yml` on a laptop (ports published, seed command available).
`production` — same images via `docker-compose.prod.yml` overrides (no published db/redis
ports, restart policies, resource limits to be tuned Phase 8). Staging = prod override on
a subdomain when the client provides a second host — never a separate codebase.


## 9. Production runbook (Phase 8)

**First-boot verification on the target host (mandatory, in order):**

1. Prerequisites: Docker Engine + Compose v2.24+ on the VPS; DNS for the site
   pointing at the host; ≥2 GB RAM free for builds.
2. `cp .env.example .env` — set `POSTGRES_PASSWORD` (URL-safe: letters/digits
   and `-`/`_` only, since Compose interpolates it into `DATABASE_URL`),
   `SESSION_SECRET` (≥32 random chars), `PUBLIC_BASE_URL=https://<domain>`,
   `COOKIE_SECURE=true` (also forced by the prod override).
3. TLS certificates into `./nginx/certs/` (`fullchain.pem`, `privkey.pem`),
   e.g. `certbot certonly --standalone` (stop nginx first) or your provider's
   files; never commit them.
4. `docker compose -f docker-compose.yml -f docker-compose.prod.yml config`
   — review the merged result (no db/redis ports; prod nginx; limits applied).
5. `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`
   then `--profile tools run --rm migrate`, then `--profile tools run --rm seed`
   with `SEED_SUPER_ADMIN_*` set (remove from `.env` afterwards).
6. Smoke: `curl -I https://<domain>/` (HSTS/CSP present, 200 after redirect),
   `/health/ready` via `docker compose exec api wget -qO- localhost:4000/health/ready`
   (or from inside the network), admin login + MFA enrol, one public campaign,
   one finance document upload/download as a scoped user.
7. **Web rewrites are build-time:** `next.config.ts` rewrites bake
   `API_INTERNAL_URL` into the build output, so the web image MUST be built
   with `API_INTERNAL_URL=http://api:4000` (the Dockerfile does this via ARG).
   Rebuilding the web image elsewhere without it silently points `/api/*`
   proxying at the wrong host — verify after build with
   `curl localhost:3000/api/v1/public/campaigns` inside the web container network.
8. Backup drill with timings: `./scripts/backup.sh` → move artifacts off-host →
   `./scripts/restore.sh` into a scratch database → verify row counts → record
   timings here. First-boot image issues (native modules) are fixed forward,
   never by weakening the config silently.

**Hardening now in `docker-compose.prod.yml` + `nginx/prod.conf`:** no published
db/redis ports; `NODE_ENV=production`, `COOKIE_SECURE=true`; read-only root
filesystems with bounded `/tmp` tmpfs (validate at first boot — drop `read_only`
per-service if the smoke fails and record why); `cap_drop: ALL`;
`no-new-privileges`; CPU/memory limits; log rotation (10m×3); nginx TLS 1.2/1.3,
HSTS, CSP, edge rate limits (auth 10r/m burst 5; API 120r/m burst 40), 10 MB body
cap matching the API upload limit.

**Not executed in the build sandbox** (must be done at step 4–7 above):
`docker compose config/up`, image builds, certbot issuance, real
backup/restore round-trip. This sandbox has no Docker/PostgreSQL; claiming
otherwise would be fabrication.
