# Decision register — accepted project defaults and remaining evidence

Status: **frozen for MVP**, subject to actual tests and explicit user-approved policy changes. Decisions derived from S1–S4 (see requirements), not claims of DataStraw internal practice.

| ID | Decision | Rationale / trade-off |
|---|---|---|
| D01 | Next.js/TS/Postgres/Prisma/Neon/Vercel, Zod, Vitest, Tailwind/shadcn | Single deployable stack; pin compatible actual versions during setup |
| D02 | Pure deterministic domain engine | Testability and reproducibility; server is authoritative, browser preview optional |
| D03 | Preserve primary allocations, backup authorization explicit | Roster planning, not unrestricted reallocation; release requires manager reason |
| D04 | Integer 1–100 capacity and optional exclusive shift windows/groups | Estimates, not actual utilization; daily granularity, no overnight/hourly optimizer |
| D05 | Plan status separate from availability; events can coincide with off | No leave/payroll semantics; default one designated off, Monday–Sunday, max six effective working days |
| D06 | Full boundary context and explicit provisional future guards | Month boundaries cannot be ignored; missing material prior context blocks verified publication |
| D07 | Partial employment prorate floor with fixed offs honored | Explicit demo convention; not HR policy; partial month not prorated |
| D08 | Calendar field precedence brand -> process -> brand date -> process date | Demand vs employee status independent; closed positive date override rejected unless explicitly open |
| D09 | MRV gap filling with bounded repair, 2/100/5000 initial limits | Practical search, no global optimality; measured tuning only |
| D10 | Sound preflight upper bounds, explicit solver outcomes | No false proof from greedy failure or primary-only shortage |
| D11 | Lexicographic backup ranking, no arbitrary numerical score | Hard eligibility first, explainable reasons and combined validation |
| D12 | Distinct valid headcount, separate process-day and staffing metrics | Avoid hiding gaps via overstaffing/aggregate percentages |
| D13 | Actual leave can be saved with gaps; unsafe work rejected | Operational truth vs planning decision; combined transaction atomic |
| D14 | Immutable snapshots, latest draft/published pointers, effective records, revision CAS | Avoid stale edits/history corruption; no enterprise event sourcing |
| D15 | Explicit lock and regeneration policy | Past dates and manual locks preserved; future invalid lock needs acknowledgement; never silent unlock |
| D16 | Isolated public demo workspaces using opaque session token | No shared writable demo, role toggle not auth; fictional data, production auth out of scope |
| D17 | 32/25/4 dataset, 20/3/2 primary distribution, December 2026 | Realistic core assessment; constructive witness and distinct failure variants |
| D18 | Unit/integration/smoke and invariant/reference tests | Actual evidence, no fabricated pass counts or performance; benchmark actual code |
| D19 | No LLM core/AI explanations, no OR-Tools service, no approval/notification | Keep time budget; deterministic messages sufficient; exact solver future possibility |
| D20 | Specs in repo, long authorized sessions with internal gates and Git | Reduce human prompting; resume from real state; independent adversarial review |

## Former open topics now resolved as design decisions
T01 weekly-off semantics: BR03–05; coexist with leave; no automatic conversion; explicit partial employment rule. T02 exact placement/repair: 05 algorithm with candidate ordering, bounds and acceptance. T03 physical model: 04 schema contract incl. effective dates, snapshots, unique scope, CAS; actual Prisma syntax/migration still implement and test. T04 healthy dataset: 14 constructive witness independently checked; engine must still independently validate and generate it. T05 regeneration/locks: 07. T06 public isolation: 03/07 workspace token/CAS; actual security tests pending. T07 performance: 05/09 benchmark plan, unknown until implementation.

## Remaining topics — not reasons for more broad brainstorming
| Item | Status | Resolve when / action |
|---|---|---|
| Actual package versions and Prisma runtime compatibility | IMPLEMENT | P0/P2: inspect stable installed docs, lock and build |
| Full engine feasibility and repair quality | TEST | P1: generate healthy seed; oracle tiny cases, benchmark; tune only if needed |
| Fixed/flexible off policy and partial employment reflect real company? | ASSUMPTION | Document now; configurable or change on explicit business feedback, not guessed HR law |
| Workload cost calibration and real shift exclusivity | ASSUMPTION | Sample costs only; needs real operations input for production |
| Future boundary provisional plan vs later actual changes | TEST / LIMIT | Validate adjacent known roster; surface conflicts, no promise about future actual coverage |
| Physical plan normalized rows vs JSON snapshot | IMPLEMENT | Choose simplest single canonical representation at P2; record actual choice |
| Master data historical policy history | LIMIT | Frozen snapshot supports historical baseline; live future-only evaluation; defer full historical HR state |
| Deployment credentials/plan/environment/DB connectivity | EXTERNAL | Owner supplies authorization when needed; no fabricated credentials/URL |
| Demo workspace abuse/expiry and auth | TEST / LIMIT | Scope isolation mandatory; bounded input, reset own, cleanup; full production auth deferred |
| Submission recipient CC printed incomplete | EXTERNAL | Verify `talent@datastraw` with official contact before sending |
| Video/LinkedIn/actual submission | EXTERNAL | Owner records/provides/sends, verify links |

## Decision change procedure
Record date, ID, original rule, new rule, reason/evidence, affected tests and docs, owner approval if business/security/scope change. Routine implementation choices can be recorded without approval. Never rewrite original requirements or hide a limitation. Keep docs synchronized after changes, avoid duplicates.
