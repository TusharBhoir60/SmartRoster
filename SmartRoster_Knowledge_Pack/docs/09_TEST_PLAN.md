# Acceptance tests and engineering gates

All tests below are specifications, not results. Implement focused Vitest engine tests with deterministic fixtures, service/integration tests for persistence and scoped access, and documented browser smoke checks. Reference IDs in tests and progress. Use small fixtures independent from seed for edge cases. Tests must assert concrete outputs and failure reasons, not just non-null. Run tests continuously during long autonomous sessions.

| ID | Fixture / action | Required evidence |
|---|---|---|
| T01 | Healthy 32/25/4 December seed; constructive witness and generated result | 20/3/2 primary brand mix, 992 target employee-days if all employed, independent validator zero errors, actual generation FEASIBLE; witness separately valid; published smoke |
| T02 | CRUD employees/pods/leads/brands/processes/allocations, mid-month join/depart, end-date authorization | No out-of-employment or expired assignments; lead/member refs valid, no historical deletion |
| T03 | All three calendar modes on Sunday and holiday; same brand CS vs NDR | Exact operating status/min; employee holiday independent; no unwanted closed demand |
| T04 | Weekday and date overrides, explicit reopening, ambiguous duplicates/closed positive override | Correct field precedence, invalid config rejected |
| T05 | No demand and zero-min operating | N/A metrics, idle working status not weekly off, no Cartesian demand |
| T06 | Process min=2, one employee duplicated, multi-process employee; overstaffed other process | Distinct staff count, no cross-process offset, duplicate error, primary obligations retained |
| T07 | Multi-brand duties 40+50 and 60+50 | Valid 90, overload 110 rejected/flagged; no zero-cost assignment; invalid day not counted as guaranteed coverage |
| T08 | Approved leave, comp-off, employee holiday and weekly-off coincidence | No work on excluded day; planned off survives; no automatic conversion of leave into off; fixed off preserved |
| T09 | Three employees, min2, all prefer Sunday; flexible offs | Target met, different off days as needed; preference warnings only; fixed offs never moved |
| T10 | Monday off then next Sunday off | 12-day streak detected under limit6; fixed/locked boundaries; adjacent month context missing blocks verified publish; provisional future warning handled |
| T11 | Partial employment week, full week crossing month, unavailable entire week | BR04 target and fixed semantics; month not prorated; explicit off can overlap leave; no invented payroll rule |
| T12 | Sole 365-day authorized employee, 1 off/week, no backup | Sound 7 vs <=6 proof on full week, partial draft, publish blocked; no unauthorized work |
| T13 | Same fixture with authorized backup, capacity and availability | Primary-only shortage not proof; valid coverage possible; multi-resource min2 handles one absent, two absent gap |
| T14 | Greedy trap and deterministic small reference enumeration | Failed search = UNRESOLVED, never false proof; proof validated by oracle on tiny fixtures; valid output always passes validator |
| T15 | Exclusive windows overlap 09–13 and 11–15, endpoints touch; incompatible groups | Overlap flagged even capacity fits; endpoint touching valid, overnight invalid config, unknown timing limitation documented |
| T16 | Same pod but no brand authorization, expired allocation | Excluded from rank, invalid manual assignment rejected |
| T17 | Leave on actual multi-brand day, baseline existing unrelated gap | All affected duties, new/persistent/worsened/resolved keys correct; clone unchanged |
| T18 | Candidate has 60 units free, two 40-unit gaps | Individual valid, combined invalid; sequential headroom update, no partial save |
| T19 | Repair requires replacing backup at exactly minimum-covered process, no overstaffing | Bounded compound repair may succeed; no new gaps/primary sacrifices; budget honored; if unresolved honest status |
| T20 | Manual add/remove and off swap; explicit primary release | Same validator, safe assignments only, coverage gap draft possible, mandatory publish block, lock rules respected |
| T21 | Actual leave with no backup | Save real event; baseline immutable, live gap; separate failed combined transaction rolls back, leave-alone action works |
| T22 | Repeat generation with permuted input insertion order | Same canonical plan/conflicts/counters, bounded termination; no clock/random dependence; preferences warning not hard |
| T23 | Regenerate with past/locked/future unlocked dates | Preserve history/locks or flag conflict; no silent unlock; preview affected changes |
| T24 | Publish V1, then leave, V2, master deactivate/name change | V1 snapshot immutable, live view accurate, V2 validated; historical labels preserved |
| T25 | Two commits with same workspace revision, same backup | One success, one stale; no overallocations; transaction rollback test |
| T26 | Two demo workspaces and forged foreign record ID/reset | No cross-workspace access or writes; own reset only; no secret in client |
| T27 | Invariant/property cases, invalid config/orphans/missing entries | Every reported feasible plan independently validates; simulation pure; no false proof; consistent stable keys; all bounds enforced |
| T28 | Browser smoke five views, month switch, grid status and gap | Correct employee/brand/process rows, coverage details and editing, no hidden aggregate shortage |
| T29 | Browser/service master data and availability/override edits | Persisted scoped changes, validation and updated roster conflicts; dynamic additions without code edits |
| T30 | Production build + public deployment + fresh evaluator session | Public URL works, healthy and conflict flows, env example, repository/setup, video 3–5 min, README eight answers, approach, LinkedIn and submission checklist |
| T31 | Benchmark 32 employees and doubled data | Record runtime environment, input size, repeated p50/p95, evaluated states, coverage quality; no promised threshold |

| T32 | Multiple-primary-brand variant in 14_SEED_DATA; E21 authorized for B21 CS and B22 CS, then unavailable on a day both operate | Actual working schedule with both assignments, correct combined capacity, all affected duties in impact; coverage independently recalculated (an affected duty may remain covered by others); no assumption that every removed duty creates a gap |
| T33 | After generation, change an operating process minimum or calendar override through manager UI/service (e.g. B21 CS min2 on an open date with only E21 assigned, E22 authorized) | Before/after affected demand and new shortage shown, unaffected assignments unchanged, valid backup or explicit unresolved gap, persisted config and revision, published baseline unchanged |

## Reference oracle and adversarial verification
For tiny cases (2–4 employees, 1–3 days or small weekly off choices), enumerate allowed work/off choices and legal authorized assignments, check with independent validator, compare feasible existence to heuristic status. Keep brute-force separate from production. A heuristic false negative is a documented limitation unless it fails required seed/demo; false positive or false infeasibility proof is a critical defect. Include tests where partial coverage is unavoidable and where repairing one gap would create another. Permute input order, verify deep equality of original plan after simulation, exercise empty and invalid input. Seed witness is not a substitute for testing generator. Add regression cases from independent code review.

## Gates
- P0 setup: package lock, scripts, basic test runner, typecheck/lint available.
- P1 engine: T03–T19, T22, T27 relevant pure cases, constructive witness + generated healthy seed T01; no critical validity bugs. T31 preliminary actual measurement. If full witness fixture not yet integrated, finish before P2 gate.
- P2 database/services: T02,T20–T26,T29 service-level, migrations/seed run in isolated local/test DB, no shared writes.
- P3 UI: T28,T29 and end-to-end generation/manual edits, five views, mandatory coverage/config controls. Required baseline change flow before optional polish.
- P4 simulator/publish: T17–T25 exercised end-to-end; no stale/combined unsafe writes. Full unit and integration regression.
- P5 review/release: T01–T31 applicable, production build, public smoke and deliverables. Record exact commands, outcomes, failures and skipped tests. Deployment access/video are external/user tasks, not auto-complete. Do not mark tests done based on docs.

Recommended scripts: `npm test` (one-shot Vitest), `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:integration` if DB configured, `npm run db:seed`, benchmark command. Adapt to chosen package manager and installed framework. Never run destructive integration tests on deployment DB. CI optional; local verified commands mandatory. Include exact versions and reproduction steps in README.
