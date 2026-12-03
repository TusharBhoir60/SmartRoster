# Known issues and open work

P0 through P4 passed their original gates. Independent re-verification on `33e24fc` confirmed that the original P5 audit defects are resolved. The parent checkpoint received a NO-GO. Local release hardening passed in the subsequent checkpoint. [Release verification](../../docs/18_RELEASE_VERIFICATION.md)

| ID | Severity | Status | Description / next step |
|---|---|---|---|
| K01 | Critical | VERIFIED P1 | The independent validator passed the healthy witness and generated roster. It detected invalid coverage, authorization, costs, shifts, availability and locks in adversarial fixtures. |
| K02 | High | VERIFIED P1 | Both fixed and flexible seed generation passed. The flexible seed initially exposed missing provisional offs beyond the last intersecting calendar week. The planner now reserves legal offs on those guard dates and the validator enforces their available entitlement. |
| K03 | High | VERIFIED P1 | Guard context, partial employment, provisionally reserved statuses and history/manual locks have pure engine tests. Snapshot and lock persistence belong to P2/P4. |
| K04 | High | VERIFIED P2 | PostgreSQL migration, workspace ownership, CAS, rollback and immutable history passed integration tests. P4 verified browser change flows and tested rollback, future lock acknowledgement and adjacent published months. |
| K05 | Medium | LIMIT | Preliminary T31 timings passed on 32 and 64 employees. Repair and placement remain bounded heuristics. Hard combinations can return unresolved, and the benchmark uses two healthy fixed off fixtures. |
| K06 | Medium | LIMIT | Workload estimates and employment policies are fictional. Shift checks handle configured same day exclusive windows and group incompatibilities. |
| K07 | High | EXTERNAL | Public deployment authorization and credentials, fresh browser smoke, video, LinkedIn and recipient verification remain release tasks. |
| K08 | Medium | LIMIT | P1 uses frozen configuration for past locked dates and current configuration for future dates. A week spanning a snapshot change uses the last employed day's weekly count and checks fixed offs per date. |
| K09 | Medium | LIMIT | The optional shared capacity feasibility bound is deferred. Daily and weekly authorization bounds are proofs. A capacity-only contradiction can be reported as unresolved even when no valid assignment combination exists. |
| K10 | Medium | VERIFIED LOCALLY | Absolute 14-day expiry, bounded cleanup and shared workspace/version quotas passed. Ten evaluators saving ten sample-size versions fit app quotas. The theoretical full store exceeds the documented Neon Free storage allowance. Confirm account headroom, schedule cleanup and observe its first run before public sign-off. |
| K11 | Medium | LOCAL MATERIALS COMPLETE | README answers, approach note, recording script, release report and runbook completed. Configured GitHub origin returned HTTP 404 anonymously. Verify evaluator access and hosted results before submission. [P5 evidence](../../docs/20_RELEASE_REPORT.md) |

## Independent audit findings

| ID | Severity | Status | Description |
|---|---|---|---|
| EA-01 | High | INDEPENDENTLY VERIFIED | Holiday and override moves retire the original key. Collision rollback, regenerated coverage and published history passed. RV-01 covers a separate Add preview discrepancy. |
| EA-02 | High | INDEPENDENTLY VERIFIED | A new draft retires only superseded future releases. A valid manual release, exact backup lock and the old published version were preserved in the same workflow. |
| EA-03 | Medium | INDEPENDENTLY VERIFIED | Customized selections receive a read-only check. Direct unsafe commits roll back and stale bindings are rejected. |
| EA-04 | Medium | INDEPENDENTLY VERIFIED | A month without employee scope and demand is ineligible for publication. Intentional zero demand with employee scope still publishes with N/A coverage. |
| EA-05 | Medium | INDEPENDENTLY VERIFIED | Pod headers show lead eligibility by date, including vacancy and frozen history. The model stores one configured lead per pod. |
| RV-01 | Medium | VERIFIED LOCALLY | Duplicate Add is rejected in preview and save. Explicit Edit and frozen history passed. |
| RV-02 | High | VERIFIED LOCALLY | Exact impact plus bounded cooperative search passed repeated concurrent reads. The reference probe contained an HTTP status reporting error. See [corrected measurements](../../docs/19_RELEASE_HARDENING.md). |

See the original reproductions and outstanding operational risks in the audit, and the corrected verification in the resolution report. [Engineering audit](../../docs/16_ENGINEERING_AUDIT.md) · [Audit resolution](../../docs/17_AUDIT_RESOLUTION.md)

New issue template: ID, severity, reproducible input, expected vs actual, command/output, relevant paths, owner, fix/test/commit, status.
