# Independent validation and conflict contract

## Formal model
For eligible employee e, configured responsibility r=(brand,process), date d: binary assignment x[e,r,d]. `a[e,d]` is effective working indicator, `q[e,r,d]` is authorization, cost w[e,r,d] positive integer, capacity C[e,d]. For each open responsibility-date required minimum R[r,d]:
- `sum_e x[e,r,d] >= R[r,d]` over distinct valid employees.
- `sum_r w[e,r,d] * x[e,r,d] <= C[e,d]`.
- `x[e,r,d] <= a[e,d]` and `x[e,r,d] <= q[e,r,d]`; closed responsibility forbids assignments.
- Designated off o[e,d] implies a[e,d]=0. For complete week sum(o)=configured target, with partial employment convention in BR04; fixed weekdays must be designated.
- For any streak window of L+1 days intersecting target month, sum(a) <= L for constant configured max L (when effective policy differs, use applicable limit at end date; MVP explicit current policy and guard context). Exclusive windows/groups may not conflict. Primary obligations on effective working/open days must be present unless explicit release.
These are constraints, not proof that heuristic solves them exhaustively.

## Validation procedure (independent of planner)
1. Parse config, scope, dates, employee/brand/process effective ranges. Recompute demand via canonical resolver. Verify target entries exactly once per employed employee/date, no out-of-month or orphan rows; guard completeness/status and locks against baseline. Validate releases and reason, no unauthorized or duplicate release.
2. Derive effective working from planned status and availability; check fixed/target offs and streak including guards. Validate assignments for active ownership, matching allocation, positive correct cost, operating status, effective working, duplicates, locked constraints, time window and group compatibility.
3. Sum capacity independently per employee-date. For overloaded or incompatible employee-days conservatively exclude all their assignments from guaranteed valid coverage; list affected responsibilities. Also exclude unauthorized/unavailable/closed/orphaned or duplicate assignments (duplicate records never add headcount; unique valid responsibility may be counted once if unambiguous, still error). If employee's working-day policy invalid, report error; don't present coverage as proof of valid roster. For primary expected duties missing, flag even if client minimum met; root causes surfaced. Do not count pending backup suggestions.
4. Calculate distinct valid employees per open responsibility-date; emit gap with required, actual, missing and candidate explanation. Recompute all demand (not just assigned records), including zero assigned. Separate preference warnings and configuration proof diagnostics. Stable sorted output, independent of insertion order.
5. `publishable` true only if no ERROR and no material incomplete context. No-demand configuration returns metrics N/A; warn if empty, reject generation if required master/config absent, do not call empty roster healthy. Guard plan remains provisional, clearly state limitations.

## Conflict taxonomy
| Code | Severity | Stable identity dimensions |
|---|---|---|
| COVERAGE_GAP | ERROR | date, brandProcessId |
| STRUCTURAL_INFEASIBILITY | ERROR | proof kind, date or week, responsibility or scope |
| PRIMARY_ONLY_SHORTAGE | WARNING | date/week, responsibility |
| PRIMARY_ASSIGNMENT_MISSING | ERROR | date, employee, responsibility |
| PRIMARY_ASSIGNMENT_BLOCKED | ERROR | date, employee, responsibility, reason |
| CAPACITY_OVERLOAD | ERROR | date, employee |
| AVAILABILITY_CLASH | ERROR | date, employee, responsibility |
| SHIFT_OVERLAP | ERROR | date, employee, canonical pair |
| WEEKLY_OFF_VIOLATION | ERROR | week, employee |
| CONSECUTIVE_WORK_LIMIT | ERROR | window start/end, employee |
| UNAUTHORIZED_ASSIGNMENT | ERROR | date, employee, responsibility |
| CLOSED_PROCESS_ASSIGNMENT | ERROR | date, employee, responsibility |
| DUPLICATE_ASSIGNMENT / DUPLICATE_ROSTER_ENTRY | ERROR | date, employee, responsibility if applicable |
| MISSING_ROSTER_ENTRY / ORPHAN_REFERENCE | ERROR | date, employee or reference |
| LOCK_VIOLATION | ERROR | date, employee, responsibility if applicable |
| INVALID_CONFIGURATION | ERROR | rule/reference, field |
| BOUNDARY_CONTEXT_MISSING | ERROR if material, WARNING otherwise | date/window, employee |
| BOUNDARY_PROVISIONAL | WARNING | month, employee or scope |
| PREFERENCE_VIOLATION | WARNING | week, employee |
| SEARCH_BUDGET_EXHAUSTED | WARNING diagnostic | run/scope |

Conflict fields: `key`, `code`, `severity`, `date?`, `weekStart?`, `employeeId?`, `brandId?`, `brandProcessId?`, `processId?`, `required?`, `actual?`, `deficit?`, `relatedIds?`, `reasonCode?`, `message`, `suggestedActions[]`, optional proof details. Canonical key does not include mutable magnitude/message; simulator identifies worsened/improved persistent conflict separately. Never use an arbitrary message string as identity. Explain exact requirement/actual and evidence. Do not store stale live conflicts as truth.

## Metrics
For required process-days with R>0: headcount fulfillment = sum min(validDistinct,R) / sum R; fully covered process-days = count(validDistinct >= R)/count(required process-days); uncovered process-days = count(validDistinct < R); completely uncovered = count(validDistinct=0); missing headcount = sum max(0,R-validDistinct). Closed and zero demand excluded from denominators; no demand => N/A, not 100%. Report mandatory conflicts and warnings separately. Overstaffing never offsets gaps. UI distinguishes operating-but-zero-min from closed. Display percentages rounded only at UI, keep integer counts. High percentage does not imply publishable; show direct error count and uncovered brands. Distinguish historical snapshot metrics from live evaluation.
