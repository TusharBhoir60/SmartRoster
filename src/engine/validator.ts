import { fixedOff } from "./availability";
import { compare, conflict, groupBy, keyOf, sortedConflicts } from "./conflicts";
import { authorizedAllocation, matchingAllocation, shiftConflict, workload } from "./constraints";
import { addDays, monday, weekday } from "./dates";
import { prepareInput, schemaConflicts } from "./input";
import type { DayContext, Prepared } from "./input";
import { coverageMetrics } from "./metrics";
import { assignedSignature, baselineIndex, dutyKey, entryKey, fullyLocked, gapKey, immutableGuard, outerGuardLimit, weekPolicy, workingOn, workWindows } from "./plan";
import { rosterPlanSchema } from "./schemas";
import type { Allocation, Conflict, Coverage, RosterEntry, RosterPlan, ValidationReport } from "./types";

export function emptyReport(issues: Conflict[]): ValidationReport {
  return { publishable: false, boundaryComplete: false, conflicts: sortedConflicts(issues), coverage: [], metrics: coverageMetrics([]) };
}

export function validateRoster(plan: unknown, input: unknown, baseline?: RosterPlan): ValidationReport {
  const context = prepareInput(input, baseline);
  if (!context.ok) return emptyReport(context.conflicts);
  const parsed = rosterPlanSchema.safeParse(plan);
  if (!parsed.success) return emptyReport(schemaConflicts(parsed.error, "plan"));
  return validatePrepared(parsed.data, context);
}

export function validatePrepared(plan: RosterPlan, context: Prepared): ValidationReport {
  if (plan.month !== context.input.month) return emptyReport([
    conflict("INVALID_CONFIGURATION", ["plan", "month"], "Plan month does not match the selected month.", ["Load the correct roster month."]),
  ]);
  const issues: Conflict[] = [];
  const entries = new Map<string, RosterEntry>();
  const duplicateEntries = new Set<string>();
  const baseline = baselineIndex(context);
  const covered = new Map<string, Set<string>>();

  for (const row of plan.entries) {
    const { date, employeeId } = row;
    const key = entryKey(row);
    if (!context.dateSet.has(date) || !context.days.get(date)?.employees.has(employeeId)) {
      issues.push(conflict("ORPHAN_REFERENCE", ["entry", employeeId, date], `No active employment for ${employeeId} on target date ${date}.`,
        ["Check the employee's effective dates and roster month."], { date, employeeId }));
      continue;
    }
    if (entries.has(key)) {
      duplicateEntries.add(key);
      issues.push(conflict("DUPLICATE_ROSTER_ENTRY", [date, employeeId], `Multiple roster entries for ${employeeId} on ${date}.`,
        ["Keep one authoritative entry for this employee and date."], { date, employeeId }));
    }
    entries.set(key, row);
  }

  const guards = new Map<string, RosterPlan["guards"][number]>();
  const duplicateGuards = new Set<string>();
  const provisional = new Set<string>();
  for (const row of plan.guards) {
    const { date, employeeId } = row;
    const key = entryKey(row);
    if (context.dateSet.has(date) || !context.days.get(date)?.employees.has(employeeId)) {
      issues.push(conflict("ORPHAN_REFERENCE", ["guard", employeeId, date], `Guard row is outside active boundary scope for ${employeeId} on ${date}.`,
        ["Remove the out-of-scope guard."], { date, employeeId }));
      continue;
    }
    if (guards.has(key)) {
      duplicateGuards.add(key);
      issues.push(conflict("DUPLICATE_ROSTER_ENTRY", [date, employeeId], `Multiple guard entries for ${employeeId} on ${date}.`,
        ["Keep one boundary status for this employee and date."], { date, employeeId }));
    }
    const known = immutableGuard(context, employeeId, date);
    if (row.source !== "PROVISIONAL" && !known) {
      issues.push(conflict("LOCK_VIOLATION", ["guardSource", date, employeeId], `Guard status for ${employeeId} on ${date} has no matching known input.`,
        ["Load verified context or mark the future guard as provisional."], { date, employeeId }));
    }
    if (date >= context.window.end && row.source === "PROVISIONAL") provisional.add(employeeId);
    guards.set(key, row);
  }
  for (const row of context.guards.values()) {
    if (row.source === "PROVISIONAL") continue;
    const actual = guards.get(entryKey(row));
    if (!actual || actual.plannedStatus !== row.plannedStatus || actual.source !== row.source) {
      issues.push(conflict("LOCK_VIOLATION", ["guard", row.date, row.employeeId], `Known boundary status changed for ${row.employeeId} on ${row.date}.`,
        ["Keep the known boundary status or coordinate a revision of the adjacent month."], row));
    }
  }
  for (const employeeId of provisional) issues.push(conflict("BOUNDARY_PROVISIONAL", [plan.month, employeeId],
    `Future boundary statuses for ${employeeId} are reserved provisionally.`, ["Recheck them against the next month's actual roster."],
    { employeeId, severity: "WARNING" }));

  const readStatus = (id: string, date: string) => {
    const key = keyOf(id, date);
    if (context.dateSet.has(date)) return duplicateEntries.has(key) ? undefined : entries.get(key)?.plannedStatus;
    if (duplicateGuards.has(key)) return undefined;
    const row = guards.get(key);
    if (date < context.window.start && !immutableGuard(context, id, date)) return undefined;
    return row?.plannedStatus;
  };
  const releases = checkReleases(plan, context, issues);

  for (const row of baseline.values()) {
    const past = row.date < context.input.asOfDate;
    const locked = fullyLocked(row, context.input.asOfDate);
    const expected = row.assignments.filter(assignment => locked || assignment.locked);
    const actual = entries.get(entryKey(row));
    const statusChange = (locked || row.locked || expected.length > 0) && (!actual || actual.plannedStatus !== row.plannedStatus || Boolean(actual.locked) !== Boolean(row.locked));
    const changedWork = expected.some(item => !actual?.assignments.some(other => assignedSignature(other) === assignedSignature(item))) ||
      (locked && actual?.assignments.length !== expected.length);
    if (statusChange || changedWork) {
      issues.push(conflict("LOCK_VIOLATION", [row.date, row.employeeId], `Locked roster work changed for ${row.employeeId} on ${row.date}.`,
        ["Restore the locked work or explicitly supersede a future manual lock."], { date: row.date, employeeId: row.employeeId }));
    }
    if (past && !context.input.historical) {
      issues.push(conflict("BOUNDARY_CONTEXT_MISSING", ["historical", row.date, row.employeeId],
        `Frozen configuration is missing for locked past work on ${row.date}.`,
        ["Provide the historical configuration snapshot."], { date: row.date, employeeId: row.employeeId }));
    }
  }
  const pastReleases = context.input.baseline?.releases.filter(row => row.date < context.input.asOfDate) ?? [];
  if (context.input.baseline) {
    const datesWithHistory = new Set([...baseline.values()].filter(row => row.date < context.input.asOfDate).map(row => row.date));
    const frozen = new Map(pastReleases.map(row => [dutyKey(row), row.reason]));
    for (const row of [...pastReleases, ...plan.releases.filter(item => datesWithHistory.has(item.date))]) {
      if (frozen.get(dutyKey(row)) !== releases.get(dutyKey(row))?.reason) {
        issues.push(conflict("LOCK_VIOLATION", ["release", row.date, row.employeeId, row.brandProcessId],
          `Historical primary release changed for ${row.employeeId} on ${row.date}.`, ["Restore the recorded release."], row));
      }
    }
  }

  for (const date of context.window.dates) {
    const day = context.days.get(date)!;
    for (const [employeeId, employee] of day.employees) {
      const key = keyOf(employeeId, date);
      const row = entries.get(key);
      if (!row) {
        issues.push(conflict("MISSING_ROSTER_ENTRY", [date, employeeId], `Missing roster entry for ${employeeId} on ${date}.`,
          ["Add a planned working or off status."], { date, employeeId }));
        continue;
      }
      if (duplicateEntries.has(key)) continue;
      const fixed = fixedOff(employee, date);
      const working = !fixed && workingOn(context, employeeId, date, readStatus);
      inspectAssignments(row, day, employee.dailyCapacity, working, fixed, releases, issues, covered,
        fullyLocked(baseline.get(key), context.input.asOfDate));
    }
  }
  const outerWeeks = groupBy(context.window.allDates.filter(date => monday(date) > context.window.weeks.at(-1)!), monday);
  for (const employeeId of context.people) {
    for (const date of context.window.allDates) {
      const status = readStatus(employeeId, date);
      const person = context.days.get(date)?.employees.get(employeeId);
      if (person && status && (date < context.window.weeks[0] || date > addDays(context.window.weeks.at(-1)!, 6)) &&
          fixedOff(person, date) && status !== "WEEKLY_OFF") {
        issues.push(conflict("WEEKLY_OFF_VIOLATION", ["guard", date, employeeId],
          `Fixed boundary off is missing for ${employeeId} on ${date}.`, ["Restore the fixed off or review the known boundary."],
          { date, employeeId }));
      }
    }
    for (const [week, dates] of outerWeeks) {
      const upper = outerGuardLimit(context, employeeId, week)!;
      const actual = dates.filter(date => readStatus(employeeId, date) === "WEEKLY_OFF").length;
      if (actual > upper) issues.push(conflict("WEEKLY_OFF_VIOLATION", ["guard", week, employeeId],
        `Provisional boundary work reserves ${actual} designated offs for ${employeeId} in the week of ${week}, exceeding the available allowance of ${upper}.`,
        ["Adjust provisional guard days within the employee's future weekly-off entitlement."],
        { weekStart: week, employeeId, required: upper, actual }));
    }
    const materialMissing = new Set<string>();
    for (const week of context.window.weeks) {
      const policy = weekPolicy(context, employeeId, week);
      if (!policy.dates.length) continue;
      const offs = policy.dates.filter(date => readStatus(employeeId, date) === "WEEKLY_OFF");
      const missing = policy.dates.filter(date => readStatus(employeeId, date) === undefined);
      for (const date of missing) materialMissing.add(date);
      const omittedFixed = policy.fixed.filter(date => {
        const status = readStatus(employeeId, date);
        return status !== undefined && status !== "WEEKLY_OFF";
      });
      if (omittedFixed.length || offs.length > policy.target || offs.length + missing.length < policy.target) {
        issues.push(conflict("WEEKLY_OFF_VIOLATION", [week, employeeId],
          `${employeeId} requires ${policy.target} designated offs for the week of ${week}, with ${offs.length} recorded${omittedFixed.length ? "; missing fixed offs on " + omittedFixed.join(", ") : ""}.`,
          ["Restore fixed offs or move an unlocked flexible off within the week."],
          { weekStart: week, employeeId, required: policy.target, actual: offs.length, relatedIds: omittedFixed }));
      }
      if (!missing.length && policy.target > 0 && policy.preferred.length && !offs.some(date => policy.preferred.includes(weekday(date)))) {
        issues.push(conflict("PREFERENCE_VIOLATION", [week, employeeId],
          `${employeeId} has no designated off on a preferred weekday in the week of ${week}.`,
          ["Consider a preferred weekday when coverage and work limits allow."], { weekStart: week, employeeId, severity: "WARNING" }));
      }
    }
    for (const window of workWindows(context, employeeId)) {
      const possible = window.dates.every(date => {
        const day = context.days.get(date);
        const status = readStatus(employeeId, date);
        return day?.employees.has(employeeId) && !day.exclusions.get(employeeId)?.length &&
          (status === "WORKING" || status === undefined);
      });
      if (!possible) continue;
      const missing = window.dates.filter(date => readStatus(employeeId, date) === undefined);
      if (missing.length) {
        for (const date of missing) materialMissing.add(date);
      } else {
        issues.push(conflict("CONSECUTIVE_WORK_LIMIT", [window.start, window.end, employeeId],
          `${employeeId} works at least ${window.limit + 1} consecutive days from ${window.start} to ${window.end} (limit ${window.limit}).`,
          ["Move an unlocked flexible off or review the locked boundary statuses."],
          { date: window.end, employeeId, required: window.limit, actual: window.limit + 1, relatedIds: [window.start, window.end] }));
      }
    }
    for (const date of context.window.allDates) {
      if (context.dateSet.has(date) || !context.days.get(date)?.employees.has(employeeId) || readStatus(employeeId, date) !== undefined) continue;
      const material = materialMissing.has(date);
      issues.push(conflict("BOUNDARY_CONTEXT_MISSING", [date, employeeId], `Missing boundary status for ${employeeId} on ${date}.`,
        ["Provide known prior statuses or reserve future guard days."], { date, employeeId, severity: material ? "ERROR" : "WARNING" }));
    }
  }

  const coverage: Coverage[] = [];
  for (const date of context.window.dates) {
    const day = context.days.get(date)!;
    for (const demand of day.demand.values()) {
      const ids = [...(covered.get(gapKey(demand)) ?? [])].sort(compare);
      const deficit = Math.max(0, demand.required - ids.length);
      coverage.push({ ...demand, employees: ids, actual: ids.length, deficit });
      if (deficit) {
        const authorized = day.byResponsibility.get(demand.brandProcessId) ?? [];
        const working = authorized.filter(allocation => !fixedOff(day.employees.get(allocation.employeeId)!, date) &&
          workingOn(context, allocation.employeeId, date, readStatus)).length;
        issues.push(conflict("COVERAGE_GAP", [date, demand.brandProcessId],
          `${demand.brandProcessId} on ${date} requires ${demand.required} distinct employees, with ${ids.length} valid assignments. ${working} of ${authorized.length} authorized employees are effectively working.`,
          ["Review working authorized backups and their workload, or arrange additional authorized staffing."],
          { ...demand, actual: ids.length, deficit, relatedIds: authorized.map(item => item.employeeId).sort(compare) }));
      }
    }
  }
  const metrics = coverageMetrics(coverage);
  if (!metrics.requiredProcessDays) {
    const hasScheduledScope = context.window.dates.some(date => context.days.get(date)!.employees.size > 0);
    if (!hasScheduledScope) {
      issues.push(conflict("EMPTY_ROSTER_SCOPE", [plan.month], "No active employees or required coverage in the selected month.",
        ["Choose an operating month or check effective employment and client dates."]));
    } else {
      issues.push(conflict("NO_DEMAND", [plan.month], "No positive coverage minimums apply in the selected month.",
        ["Check the configured operating calendars and minimums."], { severity: "WARNING" }));
    }
  }
  const conflicts = sortedConflicts(issues);
  return { conflicts, coverage, metrics, publishable: !conflicts.some(item => item.severity === "ERROR"),
    boundaryComplete: !conflicts.some(item => item.severity === "ERROR" && item.code === "BOUNDARY_CONTEXT_MISSING") };
}

function checkReleases(plan: RosterPlan, context: Prepared, issues: Conflict[]) {
  const releases = new Map<string, RosterPlan["releases"][number]>();
  for (const [key, rows] of groupBy(plan.releases, dutyKey)) {
    const { date, employeeId, brandProcessId } = rows[0];
    if (rows.length !== 1 || !rows[0].reason.trim() || !context.dateSet.has(date) ||
        !context.days.get(date)?.byEmployee.get(employeeId)?.some(item => item.type === "PRIMARY" && item.brandProcessId === brandProcessId)) {
      issues.push(conflict("INVALID_PRIMARY_RELEASE", [date, employeeId, brandProcessId],
        `A unique reason and an active primary allocation are required to release ${brandProcessId} for ${employeeId} on ${date}.`,
        ["Supply a reason for a valid primary release."], { date, employeeId, brandProcessId }));
    } else releases.set(key, rows[0]);
  }
  return releases;
}

function inspectAssignments(
  row: RosterEntry, day: DayContext, capacity: number, working: boolean, fixed: boolean,
  releases: Map<string, RosterPlan["releases"][number]>, issues: Conflict[],
  covered: Map<string, Set<string>>, wholeDayLocked: boolean,
) {
  const { employeeId, date } = row;
  const eligible = new Map<string, Allocation>();
  const matched = new Map<string, Allocation>();
  for (const [brandProcessId, items] of groupBy(row.assignments, item => item.brandProcessId)) {
    const fields = { date, employeeId, brandProcessId };
    const identity = [date, employeeId, brandProcessId];
    if (items.length > 1) issues.push(conflict("DUPLICATE_ASSIGNMENT", identity,
      `${employeeId} has duplicate assignments to ${brandProcessId} on ${date}.`,
      ["Keep one assignment per employee, responsibility and date."], fields));
    const found = items.length === 1 && matchingAllocation(day, employeeId, items[0]);
    const demand = day.demand.get(brandProcessId);
    if (!found && items.length === 1) issues.push(conflict("UNAUTHORIZED_ASSIGNMENT", identity,
      `Assignment to ${brandProcessId} lacks matching active authorization, source or configured cost for ${employeeId} on ${date}.`,
      ["Select an active allocation with its configured workload."], fields));
    if (!demand?.isOpen) issues.push(conflict("CLOSED_PROCESS_ASSIGNMENT", identity,
      `${brandProcessId} is closed or inactive on ${date}.`, ["Remove work from closed dates."], fields));
    if (!working) {
      const reasons = [...(day.exclusions.get(employeeId) ?? []), ...(fixed ? ["fixed weekly off"] : [])].join(", ");
      issues.push(conflict("AVAILABILITY_CLASH", identity,
        `${employeeId} is unavailable for ${brandProcessId} on ${date} (${reasons || row.plannedStatus}).`,
        ["Move the assignment to an authorized employee who is working."], fields));
    }
    // Use configured workload even if a duplicate or altered assignment
    // fails the coverage check. Duplicated records count the duty only once.
    const authorized = items.map(item => authorizedAllocation(day, employeeId, item)).find(Boolean);
    if (authorized) matched.set(brandProcessId, authorized);
    if (found && demand?.isOpen && working) eligible.set(brandProcessId, found);
    else if (wholeDayLocked || items.some(item => item.locked)) {
      issues.push(conflict("LOCK_VIOLATION", ["invalidLockedAssignment", ...identity],
        `Locked work for ${employeeId} on ${date} conflicts with current rules.`,
        ["Review the lock and explicitly supersede it if the date can still be revised."], fields));
    }
  }

  const allocations = [...matched.values()].sort((a, b) => compare(a.brandProcessId, b.brandProcessId));
  const total = workload(allocations);
  const overload = total > capacity;
  if (overload) issues.push(conflict("CAPACITY_OVERLOAD", [date, employeeId],
    `${employeeId} has ${total} workload units on ${date}, exceeding capacity ${capacity}.`,
    ["Remove temporary duties or arrange authorized coverage."],
    { date, employeeId, actual: total, required: capacity, relatedIds: allocations.map(item => item.brandProcessId) }));
  let incompatible = false;
  for (const [index, first] of allocations.entries()) {
    for (const second of allocations.slice(index + 1)) {
      if (!shiftConflict(first, second, day.incompatibleGroups)) continue;
      incompatible = true;
      const pair = [first.brandProcessId, second.brandProcessId];
      issues.push(conflict("SHIFT_OVERLAP", [date, employeeId, ...pair],
        `${employeeId} cannot work both ${pair.join(" and ")} on ${date} due to exclusive windows or incompatible groups.`,
        ["Assign compatible work or use a different authorized employee."], { date, employeeId, relatedIds: pair }));
    }
  }
  if (!overload && !incompatible) {
    for (const brandProcessId of eligible.keys()) {
      const key = gapKey({ date, brandProcessId });
      const ids = covered.get(key) ?? new Set<string>();
      ids.add(employeeId);
      covered.set(key, ids);
    }
  }
  if (!working) return;
  for (const item of day.byEmployee.get(employeeId) ?? []) {
    const brandProcessId = item.brandProcessId;
    if (item.type !== "PRIMARY" || !day.demand.get(brandProcessId)?.isOpen ||
        releases.has(dutyKey({ date, employeeId, brandProcessId })) || eligible.has(brandProcessId)) continue;
    const otherWork = allocations.filter(allocation => allocation.brandProcessId !== brandProcessId);
    const root = wholeDayLocked ? "LOCK" : workload(otherWork) + item.cost > capacity ? "CAPACITY" :
      otherWork.some(allocation => shiftConflict(item, allocation, day.incompatibleGroups)) ? "SHIFT" : undefined;
    const code = root ? "PRIMARY_ASSIGNMENT_BLOCKED" : "PRIMARY_ASSIGNMENT_MISSING";
    issues.push(conflict(code, root ? [date, employeeId, brandProcessId, root] : [date, employeeId, brandProcessId],
      `Primary duty ${brandProcessId} is missing for ${employeeId} on ${date}${root ? " because of " + root.toLowerCase() : ""}.`,
      ["Restore the primary duty or record an explicit release with a reason."],
      { date, employeeId, brandProcessId, reasonCode: root }));
  }
}
