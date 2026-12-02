# Architecture and stack

## Boundaries
```
Next.js UI / route handlers / server components
           | DTO validation (Zod)
           v
Application services -- revision checks, DB transactions, workspace scope
        |                           |
        v                           v
Pure TS engine                  Prisma -> PostgreSQL
 (input -> result)              immutable roster runs / mutable master data
        ^
Vitest unit/fixture tests; optional client-side previews using same functions
```
Single deployable Next.js + React + TypeScript app, Tailwind CSS and shadcn/ui; PostgreSQL via Prisma, Neon hosting and Vercel deployment; Zod runtime parsing; Vitest; no LLM or separate backend service. Use compatible actual stable package versions, pin lockfile and Node version; check official installed-library instructions during setup. Do not guess version-specific APIs or force dependencies. No requirement to build client-side simulation if server preview is simpler; either way the same engine and authoritative server validation apply.

## Suggested source layout
```
prisma/schema.prisma, migrations/, seed.ts
src/engine/{types,dates,calendar,availability,constraints,feasibility,planner,repair,validator,simulator,backup,metrics,conflicts}.ts
src/services/{roster,configuration,workspace}.service.ts
src/lib/{db,schemas,dto}.ts
src/app/{dashboard,roster,employees,brands,settings,api}/
src/components/{roster,simulator,master-data}/
tests/{engine,fixtures,integration}/
```
Combine modules if small; no layer ceremony. Use `src/engine/index.ts` public exports. No DB/framework imports in engine; DTO mapping happens outside it. Avoid duplicate coverage logic; shared pure primitive helpers are allowed, but validator recomputes independently of planner counters/caches. Engine takes canonical data, not ORM objects/Date instances. Deterministic outputs for same canonical input including explicit dates, locks and search budget. Stable string ordering (not locale-dependent), integer arithmetic; timestamps and IDs allocated outside engine. Avoid mutation of caller objects.

## Engine API (contract, not implementation)
```ts
auditFeasibility(input: PlanningInput): FeasibilityReport
generateRoster(input: PlanningInput, baseline?: RosterPlan): RosterResult
validateRoster(plan: RosterPlan, input: PlanningInput): ValidationReport
simulateChange(plan: RosterPlan, change: ProposedChange, input: PlanningInput): ImpactReport
rankBackups(gap: CoverageGap, plan: RosterPlan, input: PlanningInput): BackupCandidate[]
```
`PlanningInput`: month, asOfDate, policy/config version, employment/pod/brand/process/coverage/holiday/availability/allocations, boundary context and locks, historical baseline snapshot for locked past dates when revising, deterministic budget. `RosterPlan`: target entries, assignment refs + costs, explicit primary releases, guard statuses. `RosterResult`: plan if valid input, outcome, conflicts, metrics, proof items, search diagnostics (states explored/budget hit), no persisted status. `ValidationReport`: conflicts with stable IDs, `publishable`, coverage and boundary completeness. `ImpactReport`: baseline and candidate validation, new/resolved/persistent conflict keys, changed magnitude, affected responsibilities/dates/employees, proposed resolution plan, expected workspace revision. Use discriminated unions and explicit return types, no exceptions for normal infeasible input. Parse/validate external input before call; engine also guards invariants. Do not expose raw Prisma types to client.

## Application interfaces
Minimal route/service operations: load workspace/config, CRUD scoped master data, generate month, list/get current draft/published snapshot and live report, preview mutation, commit draft/real event/combined change, publish, reset own demo, export if time. Use server actions OR route handlers consistently. Return typed error codes (`INVALID_INPUT`, `STALE_REVISION`, `NOT_FOUND`, `VALIDATION_FAILED`, etc.) with field messages. Use 409 for stale revision if HTTP; 400/422 for invalid requests. Server computes all IDs, validation and metrics; don't accept client-authored snapshots or candidate scores. No global shared writable seed.

## Security and demo isolation
Fictional data only. Public demo creates isolated workspace lazily per browser using a cryptographically random opaque cookie token (store hash server-side, HttpOnly, Secure in production, SameSite=Lax or stricter). Every DB query/mutation scoped to workspace derived from token, not client ID; verify referenced IDs belong to same workspace. Same-origin checks on mutations, validate sizes/dates/enums, bounded generation and reset; no production secrets in bundle or logs. Rate/size limit workspace creation and generation to avoid obvious abuse; document demo limitations and clean old workspaces administratively, no cross-user reset. Role switcher is just a filter. Use environment variable connection strings; no public DB credentials. A minimal session mechanism is not employee identity/production auth. No real personal data.
