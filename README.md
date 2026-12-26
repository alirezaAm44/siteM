# Miandar Khedmat — میان‌دار خدمت

Comprehensive charity management & public donation platform: a public multilingual
website (fa/ar/en) plus an internal administration/CMS system with granular,
campaign-scoped permissions and traceable financial management.

> **Current status — Phases 0–8 complete (2026-12-24).**
> Full platform implemented and test-verified: authentication/MFA + granular
> permissions, campaigns, traceable finance (pending online pledges, manual
> donations, maker-checker expenses, adjustments, scoped exports), CMS
> (news/pages/slider/reports/settings/media), and the public fa/ar/en website.
> **100 automated tests pass**; strict typecheck and both production builds are
> green. Docker/PostgreSQL-native execution on the target host remains the
> Phase-8 first-boot verification (see `docs/DEPLOYMENT.md` §9) — the sandbox
> has no Docker, so it is documented, never claimed.
> See [`docs/PROGRESS.md`](docs/PROGRESS.md) and [`docs/PHASE_8_REPORT.md`](docs/PHASE_8_REPORT.md).
>
> **UI refinement (2026-12-25):** the public homepage was rebuilt for fidelity
> to the approved reference — and then rebuilt once more to the client's
> own supplied HTML/CSS design (1240px container, sticky header, olive
> ticker, five-column campaign grid with featured card, fixed side
> drawer). See [`docs/UI_REFINEMENT_REPORT.md`](docs/UI_REFINEMENT_REPORT.md)
> and the captures in `snapshot/`.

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
| [docs/NEXT_STEPS.md](docs/NEXT_STEPS.md) | Remaining work: Phase-8 host verification & handoff |
| [docs/PHASE_0_REPORT.md](docs/PHASE_0_REPORT.md) | Structured Phase 0 completion report (A–K) |
| [docs/PHASE_1_REPORT.md](docs/PHASE_1_REPORT.md) | Structured Phase 1 completion report (A–K) |
| [docs/PHASE_2_REPORT.md](docs/PHASE_2_REPORT.md) | Phase 2 report (A–K) — authentication & permissions |
| [docs/PHASE_3_REPORT.md](docs/PHASE_3_REPORT.md) | Phase 3 report (A–K) — campaigns |
| [docs/PHASE_4_REPORT.md](docs/PHASE_4_REPORT.md) | Phase 4 report (A–K) — finance |
| [docs/PHASE_5_REPORT.md](docs/PHASE_5_REPORT.md) | Phase 5 report (A–K) — CMS |
| [docs/PHASE_6_REPORT.md](docs/PHASE_6_REPORT.md) | Phase 6 report (A–K) — public website |
| [docs/PHASE_7_REPORT.md](docs/PHASE_7_REPORT.md) | Phase 7 report (A–K) — integration & QA |
| [docs/PHASE_8_REPORT.md](docs/PHASE_8_REPORT.md) | Phase 8 report (A–K) — security hardening & deployment |

## Reference assets

- `assets/reference/homepage-mock.png` — supplied homepage design mock (visual direction source).
- `assets/reference/logo-original.jpg` — supplied logo (source file; see brand-conflict note in DESIGN_SYSTEM.md).

These are design references provided by the client, not production assets.

## Deliverables (per phase, verified ZIPs in `deliverables/`)

- `MiandarKhedmat_Phase0.zip` — architecture/docs package (Phase 0).
- `MiandarKhedmat_Phase1.zip` — complete Phase 1 project (source, lockfile,
  migrations, Docker files, docs; excludes `node_modules`/build outputs).
  Verified by integrity test + extraction before delivery; see PHASE_1_REPORT.md §E.
- `MiandarKhedmat_Phase2.zip` … `MiandarKhedmat_Phase8.zip` — complete project
  at each phase gate (same hygiene: no secrets, no `node_modules`, no `.env`),
  each verified extractable with its hash recorded in the phase report.

## Stack (see DECISIONS.md — incl. ADR-0012 Drizzle deviation, pending ratification)

Next.js 15 web · Fastify 5 API · PostgreSQL 16 + Drizzle ORM · Redis (optional
acceleration) · Docker Compose + Nginx. TypeScript strict throughout.

## Run it

Local without Docker (tests use an embedded PostgreSQL/WASM engine):

```bash
npm install
npm test            # 100 tests: config, health, catalogue, migrations, seed, auth, permissions, campaigns, finance, CMS, public site, e2e journey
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
