# Adversarial review — errors we intend to prevent

Use this register to review real implementation, not as claims of already fixed bugs. The corresponding tests are defined in 09_TEST_PLAN.md.

| Concern / interviewer challenge | Counterexample | Correct behavior / defense | Test |
|---|---|---|---|
| Reallocating every client owner | Three primary employees, min1 | Preserve all normal responsibilities; minimum isn't workload | T06 |
| Invented capacity numbers | CS 50 units without workload data | Configurable estimates; no productivity claim | T07 |
| Hard constraints collide | One person, seven-day coverage, mandatory off | Preserve off, show shortage | T12 |
| Weekly off alone insufficient | Off Monday then following Sunday | 12 working days, independent streak limit | T10 |
| Partial month confused with partial employment | Dec 1 Tuesday | Full intersecting week with prior context, not prorate month | T10,T11 |
| Greedy false failure | Three tasks, eligible {E1,E2},{E1,E3},{E1,E3}; greedy may consume E1 on first | Valid assignment E2,E1,E3 exists; dynamic MRV/repair, honest UNRESOLVED | T14 |
| False structural proof | Sole primary but authorized Sunday backup | Include all authorized candidates in optimistic bound | T13,T27 |
| Repair only from overstaffed slots | Every covered slot at min, backup chain can swap | Compound candidate can replace before moving; validate final | T19 |
| Minimum headcount interpreted as surplus workload | Third worker on min2 process | Do not assume idle; actual assignment cost and primary duty matter | T06,T07 |
| Process match treated as authorization | Same pod CS employee has no client access | Must be authorized for brand-process | T16 |
| Individually valid combined invalid | Two 40-cost duties with 60 headroom | Recompute combined plan and commit atomically | T18,T25 |
| Arbitrary score | 35% familiarity, 20% same pod | Deterministic lexicographic rank with reasons, not confidence | T16,T22 |
| Global holiday flag | Brand A CS works holiday, NDR closed | Independent calendars and employee availability | T03,T04 |
| Duplicate headcount | Same employee two rows | Count distinct valid employee, error duplicate | T06 |
| Time overlap despite capacity | Two four-hour exclusive overlapping windows | Optional explicit windows/groups, no unknown timing guarantee | T15 |
| Published snapshot goes stale | New leave after publishing | Historical baseline vs live vs draft | T21,T24 |
| Concurrent preview | Two managers consume same capacity | Revision CAS and server validation | T25 |
| Blocking legitimate leave | No backup exists | Record fact, flag shortage; don't force work | T21 |
| Misleading percentage | 5/6 headcount, 3/4 processes covered | Show both and exact gaps; no overstaff offset | T05,T06 |
| Healthy seed always infeasible | All single-owner 365-day no backups | Construct valid witness, explicit broken variant | T01,T12 |
| Tests mistaken for correctness proof | Ten passing examples | Invariants, tiny reference oracle, independent audit; no optimality claim | T14,T27 |
| Public writable shared database | Visitor resets others' roster | Per-browser isolated scoped workspaces | T26 |
| Regeneration silently erases edits | Locked assignment and new leave | Flag lock conflict, explicit supersession; preserve past | T23 |
| History corrupted by CRUD | Deactivate old allocation/rename brand | Snapshot values, effective dates, restrict deletes | T02,T24 |
| No demand treated as perfect | Empty configuration | N/A and clear missing config | T05 |
| Unverified speed | Prior claim <15ms | Benchmark actual code | T31 |
| Scope exceeds deadline | Building approval/notifications before validator | P0 first; optional features cut | T30 |

Additional interview framing: why TypeScript heuristic rather than OR-Tools? Single stack, small fixture, testable and explainable; no global optimality. Why no LLM? Deterministic constraints require reproducibility. Scaling: benchmark, index by date/eligibility, profile repair, consider exact solver if evidence. Human retains policy, allocation authorization, final publication, genuine leave and unresolved staffing decisions. Limits: estimated workloads, daily granularity, no unknown timing, partial context and bounded heuristic. Do not claim complete HR policy, verified deployment, or performance until demonstrated.
