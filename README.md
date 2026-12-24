# Miandar Khedmat — میان‌دار خدمت

Comprehensive charity management & public donation platform: a public multilingual
website (fa/ar/en) plus an internal administration/CMS system with granular,
campaign-scoped permissions and traceable financial management.

> **Current status — Phase 0 complete, awaiting approval.**
> Phase 0 is *Requirements Analysis and Technical Architecture*. No application
> code has been written yet, by design. Do not treat this repository as runnable software yet.
> See [`docs/PROGRESS.md`](docs/PROGRESS.md) and [`docs/PHASE_0_REPORT.md`](docs/PHASE_0_REPORT.md).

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

## Reference assets

- `assets/reference/homepage-mock.png` — supplied homepage design mock (visual direction source).
- `assets/reference/logo-original.jpg` — supplied logo (source file; see brand-conflict note in DESIGN_SYSTEM.md).

These are design references provided by the client, not production assets.

## Phase 0 deliverable

`deliverables/MiandarKhedmat_Phase0.zip` — complete Phase 0 package (docs, reference
assets, `.env.example`). Verified with `unzip -t` before delivery; see PHASE_0_REPORT.md §E.

## Proposed stack (pending approval — see DECISIONS.md)

Next.js (public site + admin UI) · Fastify API · PostgreSQL 16 + Prisma · Redis ·
Docker Compose + Nginx on a VPS. Full rationale and rejected alternatives in
ARCHITECTURE.md / DECISIONS.md. Phase 1 implements the skeleton; nothing is
claimed runnable until Phase 1 tests pass.

## Development gate

Phases are executed sequentially. **Phase 1 starts only after explicit approval
of Phase 0**, including answers to the open questions listed in
PROJECT_MASTER.md §10 and PHASE_0_REPORT.md §K.
