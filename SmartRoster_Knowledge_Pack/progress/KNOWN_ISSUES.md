# Known issues and open work

P0 through P3 gates passed. The entries below record verified fixes, pending gates and current limitations.

| ID | Severity | Status | Description / next step |
|---|---|---|---|
| K01 | Critical | VERIFIED P1 | The independent validator passed the healthy witness and generated roster. It detected invalid coverage, authorization, costs, shifts, availability and locks in adversarial fixtures. |
| K02 | High | VERIFIED P1 | Both fixed and flexible seed generation passed. The flexible seed initially exposed missing provisional offs beyond the last intersecting calendar week. The planner now reserves legal offs on those guard dates and the validator enforces their available entitlement. |
| K03 | High | VERIFIED P1 | Guard context, partial employment, provisionally reserved statuses and history/manual locks have pure engine tests. Snapshot and lock persistence belong to P2/P4. |
| K04 | High | VERIFIED P2 | PostgreSQL migration, workspace ownership, CAS, rollback and immutable history passed integration tests. Core persistence browser checks passed in P3. Full change flow remains P4. |
| K05 | Medium | LIMIT | Preliminary T31 timings passed on 32 and 64 employees. Repair and placement remain bounded heuristics. Hard combinations can return unresolved, and the benchmark uses two healthy fixed off fixtures. |
| K06 | Medium | LIMIT | Workload estimates and employment policies are fictional. Shift checks handle configured same day exclusive windows and group incompatibilities. |
| K07 | High | EXTERNAL | Public deployment authorization and credentials, fresh browser smoke, video, LinkedIn and recipient verification remain release tasks. |
| K08 | Medium | LIMIT | P1 uses frozen configuration for past locked dates and current configuration for future dates. A week spanning a snapshot change uses the last employed day's weekly count and checks fixed offs per date. |
| K09 | Medium | LIMIT | The optional shared capacity feasibility bound is deferred. Daily and weekly authorization bounds are proofs. A capacity-only contradiction can be reported as unresolved even when no valid assignment combination exists. |

| K10 | Medium | LIMIT | Demo uses a fixed explicit as-of date for each workspace. Reset rotates to a fresh private workspace and retires the old one. Administrative expiry and cleanup are still release considerations. |

New issue template: ID, severity, reproducible input, expected vs actual, command/output, relevant paths, owner, fix/test/commit, status.
