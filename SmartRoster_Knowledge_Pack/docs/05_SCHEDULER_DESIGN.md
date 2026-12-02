# Scheduler — allocation-preserving deterministic heuristic

This is not an exact CSP optimizer. It finds practical schedules, detects certain proven contradictions and returns explicit unresolved gaps. Core generation preserves primary duties, chooses employee offs, then fills gaps with authorized backups. MRV means *dynamic* minimum remaining eligible candidates; do not freely optimize all employee assignments. Use stable IDs/date keys, not random tie-breaking.

## Input normalization and demand
Validate config, effective dates, policies, positive costs, reference integrity, date overrides, unique keys, boundary locks. Normalize stable arrays and build maps: active employees/date, active authorization by responsibility/date, primary by employee/date, resolved demand, availability, existing assignments/employee capacity, week/off/streak indexes. Compute demand for configured brand-process dates only. Demand record includes operating boolean and min (zero if closed). No fabricated demand on Sundays/holidays. Load guard window per BR05. Demand for target dates only. Work streak/entitlement across boundary still mandatory.

## Preflight: sound upper bounds
Run on valid inputs, report proof objects with assumptions, date/week, requirement, eligible set, bound and shortage. For each process/date, count distinct authorized effective employees who could be available (ignore flexible offs unless already locked, ignore other duties to be optimistic); if count < min, proven shortage. For a full employment/week window entirely relevant to checked demand, per process sum required employee-days; bound per employee by number of potentially available required dates, remaining possible working days under compulsory off rules (including fixed/locked offs outside required dates where applicable), using an *optimistic* bound. Simpler safe implementation: use min(eligible open dates, activeDays minus compulsory designated offs) only when full relevant week known; ignore other constraints and overlaps so bound cannot underestimate. Approved exclusion and fixed offs can reduce eligible dates; don't subtract them twice. For weeks partially outside target, only sum target demand; bound on full week, skip if context uncertain. A single primary with authorized backup is not proof of structural shortage; use all authorized candidates. For shared capacities, optional safe per-date aggregate bound: required slot costs use minimum eligible cost per slot, count each distinct slot, compare to sum of available capacities (optimistic); skip if costs unclear. Preflight does not prove feasibility. Primary-only shortage is a warning, distinct from proven infeasibility. Do not assert a contradiction from a fixed choice the planner itself made; only fixed external rules/locks. Continue to build best partial draft even with proof.

## Planning algorithm
```
function generate(input, baseline?):
  config = normalize(input); if invalid: return INVALID_INPUT
  demand = resolveTargetDemand(config)
  proof = auditFeasibility(config)
  plan = initialize all active target + guard employee-days
  apply approved exclusions, fixed offs, immutable past/neighbor dates,
       valid locked baseline statuses and explicit releases
  if locks conflict with new facts: retain historical lock in baseline,
       mark affected current draft invalid/needs review; do not auto unlock
  construct provisional working days and expected primary obligations
  for each week in chronological order touching target:
    compute required designated offs per employee (BR04)
    while remaining offs > 0:
      pick employee with fewest legal candidate days, then most affected
         required responsibilities, then employee ID
      evaluate each possible flexible off day (see below)
      select best legal candidate using lexicographic order; update plan
      if none: record weekly-off/streak issue; no silent policy violation
  correct streaks through legal flexible-off moves, if possible
  materialize primary obligations on effective working/open days
  record primary commitments blocked by capacity/shift or locks
  fill gaps with dynamic MRV using authorized backup candidates
  bounded local repair for remaining gaps and movable policy violations
  report = validateRoster(plan, config)  // full independent pass
  outcome = classify(report, proof, budget)
  return plan, report, proof, search counters, outcome
```
Initial provisional work may temporarily violate streak until offs placed; never publish intermediate. Candidate off selection must evaluate whether remaining off slots can still meet target and known fixed/locked constraints; do not reject every day solely because unplaced future offs make intermediate streak invalid. Check completed windows and optimistic existence of remaining legal offs; for final placement recompute streak exactly. If a completed streak violation cannot be fixed, draft shows it. Candidate off ranking: (1) no new immutable status/entitlement violation, minimize remaining completed streak violations and avoid provably impossible residual entitlement; (2) lowest projected uncovered headcount across all impacted process-days (recompute primary + feasible available backup estimates, not assume each gap can independently consume same backup); (3) fewest affected fully uncovered process-days; (4) preference match; (5) stable least undesirable-day workload imbalance (simple prior-week counts if available, else skip); (6) retain previous flexible choice if applicable; (7) ISO date. Overlap with approved exclusion is permitted and ordinarily no added demand loss. For a concrete initial scoring implementation, materialize valid primary duties on the affected dates, then perform a single deterministic direct-backup gap-fill pass with a shared per-employee remaining-capacity ledger; count projected deficits after this pass. No nested repair search during off scoring. This is a heuristic estimate, not proof. Sort primary duties by stable responsibility key, with locked valid assignments first; assign if legal, flag every missing duty (and root capacity/shift reason), never imply minimum coverage alone is enough. On invalid locked work, report/reject as per change spec rather than counting it as valid.

## Gap filling and backup ranking
Build deficits `max(0, min - validDistinctStaff)` per required process-day. Recompute after each assignment; choose deficit with fewest currently eligible distinct remaining candidates, then larger deficit / more constrained shared candidates, then date, brandProcess ID. Skip exhausted gap in current pass to avoid infinite loop; reconsider after state change. Candidate must have authorization, effective working day, no duplicate, capacity/compatibility and no new hard violation. Rank lexicographically by existing brand familiarity (active or primary on brand), same pod as affected primary (if multiple, any; no invented pod if none), fewer disruptions to existing duties, larger remaining capacity AFTER assignment, lower workload in week, stable employee ID. If a candidate is needed by multiple constrained gaps, prefer least starvation of remaining candidate sets before ordinary tie-breakers in generator. Never rank unauthorized people. Combined plan recalculates headroom after every assignment. Provide top three valid suggestions per gap; explain reasons, no invented confidence score. If no safe candidate, show reason counts and manager action (authorize trained backup or adjust staffing); do not automatically change authorization or entitlement.

## Bounded repair
Direct add unused authorized capacity first. Try moving a flexible off within same week (preserve entitlement, locks, all employee rules and evaluate both dates), then move an existing temporary backup to another gap if safe replacement can cover original, then bounded chain of at most two reassignment/offs moves (P2 deeper search). Primary assignments only move if a flexible off changes or explicit manager release; never automatically discard a primary to fill an unrelated hole. Simulate compound candidate on clone, not live plan. Intermediate trial states may temporarily have coverage gaps; accept only final candidate. Recompute independent validation for changed scope or whole plan; whole-plan validation is acceptable for small sample. No new safety, authorization, capacity, primary, lock or working-rule violations; no new fully uncovered required process-day or worsened existing deficit unless an explicitly reviewed tradeoff (automatic repair does not trade one shortage for another). Prefer strict lexicographic improvement `(employee/policy violation count, total uncovered headcount, uncovered process-day count, missing primary count, disruption, preference violations)` with safety restrictions above. A policy repair that changes availability may improve employee safety while increasing coverage shortage only if unavoidable to enforce compulsory employee rules; report it, not as a coverage repair. Do not oscillate; visited canonical state fingerprints and strictly improving accepted moves. Hard limits: depth 2, max 100 evaluated states per conflict and 5,000 per generation, deterministic counters (initial defaults; benchmark and tune). Once no improvement or budget reached, stop; report remaining gaps and budget hit, never claim impossible merely because no repair found.

## Classification
- INVALID_INPUT: malformed or contradictory rule definitions; no generation if unsafe to interpret.
- PROVEN_INFEASIBLE: sound proof for current mandatory config/locks; partial draft possible.
- INCOMPLETE_CONTEXT: material missing guard or required facts; not publishable. Proof may coexist, retain both diagnostics.
- FEASIBLE: independent validation has no errors or material incomplete context.
- UNRESOLVED: otherwise (heuristic failure, unmet policy or coverage). Warnings alone do not prevent FEASIBLE.
Never treat `UNRESOLVED` as proof. Deterministic classification priority invalid > proven > incomplete > feasible/unresolved, retain all reasons. Publication is based on actual validator and context, not solver label alone. If proof contradicts a valid witness, treat as engine bug and block release.

## Complexity and benchmarking
Index by date/employee/responsibility; naive candidate scan roughly O(targetDemand * eligibleEmployees) per pass, dynamic MRV recalculation and repair increase work. Avoid claiming exact complexity for full implementation before inspection. Count evaluated candidates/repair states; benchmark fixture with 32 staff and doubled sample, report hardware/runtime/node version, input size, p50/p95 from repeated runs, coverage quality and failures. No <15 ms promise or optimality claim. Consider exact CP-SAT only if evidence justifies future work. Small exhaustive reference fixtures test feasibility oracle, not production solver.
