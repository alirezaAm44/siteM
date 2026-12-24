# Miandar Khedmat — میان‌دار خدمت

Comprehensive charity management & public donation platform: a public multilingual
website (fa/ar/en) plus an internal administration/CMS system with granular,
campaign-scoped permissions and traceable financial management.

> **Current status — Phase 1 complete, awaiting approval.**
> Phase 1 (infrastructure & database) is implemented: npm-workspaces monorepo
> (`apps/api` Fastify, `apps/web` Next.js skeleton, `packages/shared`), full
> 29-table database schema + migration, health endpoints, env-guarded seed,
> Docker Compose files, and 26 passing automated tests. Auth, campaigns,
> finance flows and the real UI arrive in Phases 2–6 — the web page is an
> honest Phase-1 status skeleton, not the final site.
> See [`docs/PROGRESS.md`](docs/PROGRESS.md) and [`docs/PHASE_1_REPORT.md`](docs/PHASE_1_REPORT.md).

## Documentation index

| Document | Contents |
|---|---|
| [docs/PROJECT_MASTER.md](docs/PROJECT_MASTER.md) | Scope, functional/non-functional requirements, acceptance criteria, open questions |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, stack rationale, module boundaries, request flows |
| [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Proposed entities, relationships, constraints, financial-integrity design |
| [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | API conventions and proposed endpoint catalogue |
| [docs/SECURITY.md](docs/SECURITY.md) | Threat model and security controls by phase |
| [docs/PERMISSIONS.md](docs/PERMISSIONS.md) | Granular permission + scope model, enforcement algorithm, test matrix |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Visual direction extracted from the supplied reference mock, RTL/LTR rules |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Target deployment topology, Docker/Compose/Nginx strategy, backup & updates |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy, suites per phase, permission-boundary tests |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architecture Decision Records (ADR-0001 …) |
| [docs/PROGRESS.md](docs/PROGRESS.md) | Completed work, current phase, known issues |
| [docs/NEXT_STEPS.md](docs/NEXT_STEPS.md) | Exact next tasks (Phase 1), gated on approval |
| [docs/PHASE_0_REPORT.md](docs/PHASE_0_REPORT.md) | Structured Phase 0 completion report (A–K) |
| [docs/PHASE_1_REPORT.md](docs/PHASE_1_REPORT.md) | Structured Phase 1 completion report (A–K) |

## Reference assets

- `assets/reference/homepage-mock.png` — supplied homepage design mock (visual direction source).
- `assets/reference/logo-original.jpg` — supplied logo (source file; see brand-conflict note in DESIGN_SYSTEM.md).

These are design references provided by the client, not production assets.

## Deliverables (per phase, verified ZIPs in `deliverables/`)

- `MiandarKhedmat_Phase0.zip` — architecture/docs package (Phase 0).
- `MiandarKhedmat_Phase1.zip` — complete Phase 1 project (source, lockfile,
  migrations, Docker files, docs; excludes `node_modules`/build outputs).
  Verified by integrity test + extraction before delivery; see PHASE_1_REPORT.md §E.

## Stack (see DECISIONS.md — incl. ADR-0012 Drizzle deviation, pending ratification)

Next.js 15 web · Fastify 5 API · PostgreSQL 16 + Drizzle ORM · Redis (optional
acceleration) · Docker Compose + Nginx. TypeScript strict throughout.

## Run it (Phase 1)

Local without Docker (tests use an embedded PostgreSQL/WASM engine):

```bash
npm install
npm test            # 26 tests: config, health, catalogue, migrations, seed
npm run typecheck
npm run build       # shared + api + web production builds
```

Full dev stack with Docker (requires Docker — **not yet executed in the
Phase-1 sandbox**, see PHASE_1_REPORT §E):

```bash
cp .env.example .env   # edit every CHANGE_ME secret
docker compose up --build
docker compose --profile tools run --rm migrate
docker compose --profile tools run --rm seed   # needs SEED_* in .env
open http://localhost:8080
```

## Development gate

Phases are executed sequentially. **Phase 2 starts only after explicit approval
of Phase 1**, including ratification of ADR-0012 and answers to the open
questions listed in PROJECT_MASTER.md §10 and PHASE_1_REPORT.md §K.
