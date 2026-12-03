# Session log

## Specification freeze (initial handoff)
- Scope: consolidate DataStraw assessment, initial ChatGPT/Gemini designs, Hybrid V2, adversarial review, final decision register and autonomous workflow.
- Result: repository-ready Markdown knowledge pack; no app code or deployment. Assumptions and remaining empirical work documented. Source assessment read; traceability mapped.
- Verification: document checks and separate constructive witness audit only (see seed spec); application tests/build not run.
- Next: P0 foundation, follow AGENTS.md and phase gates.

## Assessment compliance review v1.1
- Reviewed the supplied seven-page PDF against the knowledge pack; added `docs/15_ASSESSMENT_COMPLIANCE.md`, linked phase/release gates, and added explicit T32/T33 acceptance cases.
- No application code or tests executed for these new cases. Existing seed witness is independent of production implementation.

## Append after each session or interruption
Date/time; agent/phase; task IDs; files changed; commands and actual results; completed verification; issues and decisions; Git branch/commit or reason not committed; next task; external blockers. Avoid long chat transcripts and unverifiable claims.

## 2026-12-03 · P0 foundation

- Initialized the application at the existing Git root and preserved the frozen specifications in their existing directory. Added the pinned Next.js, React, Prisma, Tailwind, Zod, TypeScript, ESLint and Vitest setup, a local app shell, domain types and a smoke test.
- The system Node 20 build passed but the Prisma installation exposed a transitive Node 22 minimum. Node 24.23.0 was installed through npm exec and pinned. A scoped Effect 3.22.6 CLI override addressed the audit finding. ESLint 9 follows the declared peer support of the Next.js lint plugins.
- On the pinned runtime, `npm ci`, `npm test` (1 passed), `npm run typecheck`, `npm run lint`, `npm run build`, `npm exec --no -- prisma --version` and `npm audit` passed. The initial Python command returned 127 because only `python3` is installed. `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py` passed.
- No mandatory A01–A18 browser or engine item is complete at this gate. Database schema and connectivity belong to P2.

## 2026-12-03 · P1 scheduler and independent validation

- Completed P1a–P1d. Implemented runtime configuration checks, effective date and calendar resolution, availability and guarded weekly offs, sound daily and weekly proofs, primary assignment preservation, dynamic MRV backup filling and bounded compound repair. Added independent validation and coverage metrics plus pure impact preview, ranked backups, lock acknowledgement, primary release and all-or-nothing combined selection.
- The first engine seed run passed six cases and failed the flexible variant because extra January guard days lacked provisional flexible offs. Fixed guard reservations and verified both the valid continuation and the case where a partial employee week permits no additional off. The fixed seed continued to pass.
- A repeatable repair fixture verified that moving a temporary backup from a duty with exactly minimum coverage can resolve the target gap. The trial must also fill the predecessor duty. An exhaustive oracle compared 48 tiny configurations against the independent validator and sound proofs. An explicit zero budget reproduced an unresolved result.
- `npm ci` and `npm audit` passed on Node 24.23.0 and npm 10.8.2 with zero audited vulnerabilities. npm reports ESLint 9 as deprecated. The pinned Next.js ESLint plugins use this compatible ESLint major.
- `npm test` passed 29 across six files. `npm run typecheck`, `npm run lint -- --max-warnings 0` and `npm run build` exited 0. `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py` exited 0 and passed the healthy witness, cross-brand leave, multi-resource absence and structural shortage cases. The TypeScript tests generated and validated the healthy schedule separately.
- `npm run benchmark` (T31) exited 0 on Linux 6.8.0-149-generic, Intel Core i5-13450HX, 16 available logical CPUs, Node 24.23.0. Percentiles use nearest rank over timed generation calls after warmup. Runtime measurements include input preparation, generation and validation.

| Employees / brands | Responsibilities | Entries | Required slots / gaps | Backup candidate checks / repair states | Samples | p50 | p95 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 32 / 25 | 41 | 992 | 1211 / 0 | 1132 / 0 | 31 | 49.94 ms | 56.11 ms |
| 64 / 50 | 82 | 1984 | 2422 / 0 | 4524 / 0 | 21 | 98.80 ms | 101.60 ms |

- Main branch. P0 checkpoint `8867f36`. P1 checkpoint commit title is `Implement and verify SmartRoster scheduling engine`. See TASKS.md for engine evidence by assessment item. P2 is the next implementation gate. DB migration and integration, browser interactions, public deployment and release remain pending.

## 2026-12-03 · P2 PostgreSQL and transactional services

- Added Prisma 7.10.1 PostgreSQL adapter, relational workspace-scoped schema, numeric/date/ownership constraints and a database trigger that permits only the draft-to-published metadata transition on a run. Stored each run as one typed plan snapshot plus its full configuration and guard context. Restored published labels from the selected run and evaluated live views separately.
- Added lazy random cookie workspaces, token hashing, bounded provisioning/generation, revision CAS, scoped master writes and consistent reads. Reset creates a fresh workspace and retires the caller's prior workspace without deleting history.
- Added a typed same-origin API for generation, configuration, changes and publication. A commit recomputes the preview inside the revision transaction, stages the facts, checks requested backups, and saves everything together.
- Applied the migration to a new isolated PostgreSQL 14 instance. `npm run db:seed` inserted 32 employees, 25 brands and 41 responsibilities. `npm run test:integration` passed seven database tests. `npm test` passed 29 engine tests. Typecheck, lint with zero warnings, production build and npm audit passed. The first lock test used a Thursday on which the employee already had 90 units of work. The server correctly rejected the extra backup, and the fixture now selects a verified Friday candidate.
- Next gate is P3. Browser controls and smoke are pending. P1 engine files and tests are unchanged. Checkpoint title is `Add verified PostgreSQL persistence and roster services`.

## 2026-12-03 · P3 operational interface

- Added the monthly roster dashboard, shared accessible matrix, all five perspectives, coverage and conflict details, employee day editing, and Team, Clients and Settings configuration forms. All roster data comes from the persisted workspace API.
- Applied the migration to the separate `smartroster_browser` database. Production build and Playwright smoke passed using Google Chrome 154. The first browser run reached the employee creation form but the implicit select label was ambiguous to Playwright. Explicit accessible names and field descriptions fixed the focus and form targeting.
- `npm run test:e2e` passed two browser tests for T28 and T20/T29. Typecheck, lint with zero warnings, 29 engine tests, seven integration tests and npm audit passed. P1 source and tests are unchanged.
- The checkpoint is titled `Build and verify the SmartRoster operational interface`. Continue to P4.
