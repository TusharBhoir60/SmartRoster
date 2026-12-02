# Autonomous implementation roadmap

Target 16 focused hours (planning budget, not promise; four-day submission deadline). No repeated prompt every few minutes. One agent can continue through multiple authorized gates, using code/tests and progress docs as context. Stop before irreversible/external actions without approval. A separate fresh review session should inspect actual code, not reinvent architecture. Allocate time to required submission, not only implementation.

| Phase | Target budget | Work | Exit gate |
|---|---:|---|---|
| P0 Foundation | 1 h | Initialize repository, compatible Node/Next/TS/Tailwind/Prisma/Vitest/Zod setup; pin dependencies; scripts; domain types; Git | Toolchain verified, smoke test, no secrets |
| P1 Engine | 4 h | Date/calendar/availability, primary planner, weekly-off placement, feasibility, MRV, repair, validator/metrics, fixtures, simulator pure functions | Independent validator, healthy witness AND actual generated result, critical unit tests and repeatability; measured preliminary benchmark |
| P2 Persistence | 2 h | Prisma schema/migrations, seed, workspace isolation, revision transaction, version snapshots, CRUD/service interfaces | Local DB and integration tests, stale/ownership/rollback, history integrity |
| P3 Operational UI | 4 h | Master data, calendars/availability, month generator, five matrix views, editing/validation, coverage metrics | P0 requirements usable, browser smoke, no hardcoded data |
| P4 Change flow | 2 h | What-if preview, safe ranked backups, leave-alone/combined commit, revisions/publication | Cross-brand impact + multi-resource scenario, unsafe/stale rejection, end-to-end tests |
| P5 Audit/release | 3 h | Independent code review, fix critical findings, regression, build, deployment, README/approach, video prep | Actual test evidence, public smoke, submission checklist (external tasks require user) |

Phase gates in `09_TEST_PLAN.md`. Track A01–A18 in `15_ASSESSMENT_COMPLIANCE.md`; P4 must include T32/T33 (multiple primary brands and client requirement change), P5 must record evidence for every mandatory PDF item. P1 core correctness is non-negotiable; do not start dependent UI if validator gives false valid results. A minimal safe server-side change preview is acceptable if elaborate drawer not ready. P2 can use JSON plan snapshots to avoid excessive normalization (document decision), not bypass data integrity. Start public deploy preparation early enough to handle credentials/runtime issues, no unsanctioned provisioning.

## Work loop inside long sessions
Read relevant authoritative docs and progress, inspect repo and existing diff; pick next task IDs; implement in small coherent changes; run focused tests after each unit; fix failures; run gate; record actual results and checkpoint; continue if authorized. Agent should not ask permission for routine implementation choices. Context compression/interruption: persist state before stopping, resume with reusable prompt. If tool limits stop execution, no claims of background work. Do not rely on one conversation or one giant untested diff.

## Cut order if time runs short
First drop CSV, dashboards/advanced fairness, alternative comparison/history UI, deep chains beyond direct/one-step repair, browser-side simulation (keep server preview), decorative components. Use simpler CRUD forms, one matrix and compact snapshots. Do not cut distinct coverage, independent validation, core calendar/availability/offs, authorized multi-brand work, five views, manual edit, post-generation change, realistic seed, public deployment, README/video. If a nonmandatory V2 guardrail cannot be completed, explicitly document exact scope and limitation; do not silently change semantics or mislabel invalid schedules.

## Review and ownership
Builder writes code/tests; reviewer read-only first provides severity, minimal reproduction, expected/actual, file lines, proposed fix; builder fixes confirmed findings and reruns regression. Owner approves changes to business meaning, scope, external services and release. Owner should understand domain types, scheduler trace and validator, not only demo UI. Avoid concurrent edits by multiple agents. Git checkpoints after each gate, preserve user changes and no secret commits.
