import { fixedOff } from "./availability";
import { applyPreparedBackups, finishSteps, recommendSteps, reserveSearch } from "./backup";
import { overrideKey } from "./calendar";
import { compare, conflict, keyOf, magnitude, newSafetyErrors } from "./conflicts";
import { matchingAllocation, toAssignment } from "./constraints";
import { monday } from "./dates";
import { assignmentBlock } from "./fill";
import { prepareInput, schemaConflicts } from "./input";
import type { Prepared } from "./input";
import { assignedSignature, canonicalPlan, dutyKey, entryKey, gapKey, reconcileReleases } from "./plan";
import { configurationSchema, proposedChangeSchema, rosterPlanSchema } from "./schemas";
import type {
  BackupSelection, Conflict, ImpactDiff, ImpactReport, ImpactResult, PlanningInput, ProposedChange, RosterEntry, RosterPlan,
} from "./types";
import { validatePrepared } from "./validator";

function diffConflicts(before: Conflict[], after: Conflict[]): ImpactDiff {
  const previous = new Map(before.map(item => [item.key, item]));
  const next = new Map(after.map(item => [item.key, item]));
  return {
    newConflicts: after.filter(item => !previous.has(item.key)),
    resolvedConflicts: before.filter(item => !next.has(item.key)),
    persistentConflicts: after.flatMap(item => {
      const old = previous.get(item.key);
      if (!old) return [];
      const delta = Number(item.severity === "ERROR") - Number(old.severity === "ERROR") || magnitude(item) - magnitude(old);
      return [{ before: old, after: item, change: delta > 0 ? "WORSENED" : delta < 0 ? "IMPROVED" : "UNCHANGED" }];
    }),
  };
}

function changeError(message: string, identity: string[], code: Conflict["code"] = "INVALID_CONFIGURATION") {
  return conflict(code, ["change", ...identity], message, ["Review the selected dates, authorization and locks."]);
}

function replace<T>(rows: T[], row: T, identity: (value: T) => string): T[] {
  return [...rows.filter(value => identity(value) !== identity(row)), row];
}

function futureMutable(row: RosterEntry | undefined, date: string, input: PlanningInput): row is RosterEntry {
  return Boolean(row && date >= input.asOfDate && !row.locked && !row.assignments.some(item => item.locked));
}

function safeMutation(plan: RosterPlan, change: ProposedChange, context: Prepared) {
  const input = structuredClone(context.input);
  const affectedDates = new Set<string>();
  const affectedEmployees = new Set<string>();
  let needsAcknowledgement = false;
  plan.releases = reconcileReleases(plan.releases, context);
  if (change.type === "AVAILABILITY") {
    input.availability = replace(input.availability, change.event, row => row.id);
  } else if (change.type === "COVERAGE_OVERRIDE") {
    const { override, original } = change;
    const dates = [override.date, ...(original ? [original.date] : [])];
    if (dates.some(date => date < input.asOfDate)) return { error: changeError("Historical coverage cannot be changed in an existing roster.", dates, "LOCK_VIOLATION") };
    if (change.createOnly && (original || input.overrides.some(row => overrideKey(row) === overrideKey(override)))) {
      return { error: changeError("A date override already exists at that date and scope.", [overrideKey(override)]) };
    }
    if (original) {
      const source = overrideKey(original);
      const destination = overrideKey(override);
      if (!input.overrides.some(row => overrideKey(row) === source)) return { error: changeError("The original date override no longer exists.", [source]) };
      if (source !== destination && input.overrides.some(row => overrideKey(row) === destination)) {
        return { error: changeError("A date override already exists at the destination.", [destination]) };
      }
      input.overrides = input.overrides.filter(row => overrideKey(row) !== source);
    }
    input.overrides = replace(input.overrides, override, overrideKey);
    dates.forEach(date => affectedDates.add(date));
  } else if (change.type === "HOLIDAY") {
    const { holiday, originalDate } = change;
    if (originalDate && !input.holidays.some(row => row.date === originalDate)) {
      return { error: changeError("The original holiday no longer exists.", [originalDate]) };
    }
    if (originalDate !== holiday.date && input.holidays.some(row => row.date === holiday.date)) {
      return { error: changeError("A holiday already exists on the destination date.", [holiday.date]) };
    }
    input.holidays = [...input.holidays.filter(row => row.date !== originalDate), holiday];
    if (originalDate) affectedDates.add(originalDate);
    affectedDates.add(holiday.date);
  } else if (change.type === "ALLOCATION") {
    input.allocations = replace(input.allocations, change.allocation, row => row.id);
  } else if (change.type === "OFF_SWAP") {
    const { employeeId, from, to } = change;
    const entryFrom = plan.entries.find(row => row.date === from && row.employeeId === employeeId);
    const entryTo = plan.entries.find(row => row.date === to && row.employeeId === employeeId);
    const personFrom = context.days.get(from)?.employees.get(employeeId);
    const personTo = context.days.get(to)?.employees.get(employeeId);
    if (!futureMutable(entryFrom, from, input) || !futureMutable(entryTo, to, input)) {
      return { error: changeError("Only unlocked future draft statuses can be moved.", [employeeId, from, to], "LOCK_VIOLATION") };
    }
    if (!personFrom || !personTo || monday(from) !== monday(to) || fixedOff(personFrom, from) ||
        entryFrom.plannedStatus !== "WEEKLY_OFF" || entryTo.plannedStatus !== "WORKING") {
      return { error: changeError("Move a flexible off to a working date in the same week.", [employeeId, from, to], "WEEKLY_OFF_VIOLATION") };
    }
    entryFrom.plannedStatus = "WORKING";
    entryTo.plannedStatus = "WEEKLY_OFF";
    entryFrom.locked = true;
    entryTo.locked = true;
    entryTo.assignments = [];
    const day = context.days.get(from)!;
    const releases = new Set(plan.releases.map(dutyKey));
    for (const allocation of (day.byEmployee.get(employeeId) ?? []).slice().sort((a, b) => compare(a.brandProcessId, b.brandProcessId))) {
      if (allocation.type !== "PRIMARY" || releases.has(dutyKey({ ...entryFrom, brandProcessId: allocation.brandProcessId }))) continue;
      if (!assignmentBlock(day, entryFrom, allocation, false)) entryFrom.assignments.push(toAssignment(allocation));
    }
    affectedDates.add(from);
    affectedDates.add(to);
    affectedEmployees.add(employeeId);
  } else if (change.type === "REMOVE_ASSIGNMENT") {
    const { employeeId, date, brandProcessId, reason } = change;
    const entry = plan.entries.find(row => row.date === date && row.employeeId === employeeId);
    const removed = entry?.assignments.find(item => item.brandProcessId === brandProcessId);
    if (!entry || !removed) return { error: changeError("The selected roster assignment does not exist.", [date, employeeId, brandProcessId]) };
    if (date < input.asOfDate || removed.locked) {
      return { error: changeError("The selected assignment is locked.", [date, employeeId, brandProcessId], "LOCK_VIOLATION") };
    }
    if (removed.source === "PRIMARY") {
      if (!reason) return { error: changeError("A primary release requires an explicit reason.", [date, employeeId, brandProcessId], "INVALID_PRIMARY_RELEASE") };
      plan.releases = replace(plan.releases, { employeeId, date, brandProcessId, reason }, dutyKey);
    }
    entry.assignments = entry.assignments.filter(item => item.brandProcessId !== brandProcessId);
    affectedEmployees.add(employeeId);
    affectedDates.add(date);
  }

  const next = prepareInput(input);
  if (!next.ok) return { errors: next.conflicts };
  if (change.type === "ALLOCATION") plan.releases = reconcileReleases(plan.releases, next);
  if (change.type === "AVAILABILITY" || change.type === "ALLOCATION") {
    const baseline = new Map(input.baseline?.entries.map(row => [entryKey(row), row]) ?? []);
    for (const date of context.window.allDates) {
      if (date < input.asOfDate) continue;
      const previous = context.days.get(date)!;
      const current = next.days.get(date)!;
      for (const id of next.people) {
        const before = previous.exclusions.get(id) ?? [];
        const after = current.exclusions.get(id) ?? [];
        if (keyOf(...before) !== keyOf(...after)) {
          affectedEmployees.add(id);
          affectedDates.add(date);
        }
      }
    }
    for (const row of plan.entries) {
      if (row.date < input.asOfDate) continue;
      const before = context.days.get(row.date);
      const after = next.days.get(row.date);
      if (!before || !after) continue;
      const newlyExcluded = !before.exclusions.get(row.employeeId)?.length && Boolean(after.exclusions.get(row.employeeId)?.length);
      const removed = row.assignments.filter(item => newlyExcluded ||
        (matchingAllocation(before, row.employeeId, item) && !matchingAllocation(after, row.employeeId, item)));
      if (!removed.length) continue;
      affectedEmployees.add(row.employeeId);
      affectedDates.add(row.date);
      const baselineEntry = baseline.get(entryKey(row));
      const lockedItems = removed.filter(item => item.locked || baselineEntry?.assignments.some(work =>
        work.locked && work.brandProcessId === item.brandProcessId));
      if (lockedItems.length && !change.acknowledgeLocks) needsAcknowledgement = true;
      row.assignments = row.assignments.filter(item => !removed.includes(item) ||
        (!change.acknowledgeLocks && lockedItems.includes(item)));
      if (change.acknowledgeLocks && baselineEntry && lockedItems.length) {
        const superseded = new Set(lockedItems.map(item => item.brandProcessId));
        baselineEntry.assignments = baselineEntry.assignments.filter(item => !superseded.has(item.brandProcessId));
      }
    }
  }
  return { input, affectedDates, affectedEmployees, needsAcknowledgement };
}

export function* simulateChangeSteps(initialPlan: unknown, proposal: unknown, initialInput: unknown,
  { suggestBackups = true }: { suggestBackups?: boolean } = {}): Generator<void, ImpactResult> {
  const parsed = rosterPlanSchema.safeParse(initialPlan);
  if (!parsed.success) return { ok: false, errors: schemaConflicts(parsed.error, "plan") };
  const change = proposedChangeSchema.safeParse(proposal);
  if (!change.success) return { ok: false, errors: schemaConflicts(change.error, "change") };
  const plan = canonicalPlan(parsed.data);
  const initial = prepareInput(initialInput);
  if (!initial.ok) return { ok: false, errors: initial.conflicts };
  if (plan.month !== initial.input.month) return { ok: false, errors: [changeError("Plan is for a different month.", [plan.month])] };

  const reference = initial.input.baseline ?? plan;
  const historical = initial.input.historical ?? (!initial.input.baseline ? configurationSchema.parse(initial.input) : undefined);
  const context = prepareInput({ ...initial.input, baseline: reference, historical });
  if (!context.ok) return { ok: false, errors: context.conflicts };

  const baseline = validatePrepared(plan, context);
  let candidatePlan = structuredClone(plan);
  const mutation = safeMutation(candidatePlan, change.data, context);
  if (mutation.error) return { ok: false, errors: [mutation.error], baseline };
  if (mutation.errors) return { ok: false, errors: mutation.errors, baseline };
  const candidateContext = prepareInput(mutation.input);
  if (!candidateContext.ok) return { ok: false, errors: candidateContext.conflicts, baseline };

  if (change.data.type === "ASSIGN_BACKUP") {
    const applied = applyPreparedBackups(candidatePlan, [change.data.selection], candidateContext, false);
    if (!applied.ok) return { ok: false, errors: applied.errors, baseline };
    candidatePlan = applied.plan;
  }
  candidatePlan = canonicalPlan(candidatePlan);
  const candidate = validatePrepared(candidatePlan, candidateContext);
  if (change.data.type === "OFF_SWAP" || change.data.type === "REMOVE_ASSIGNMENT") {
    const errors = newSafetyErrors(baseline, candidate);
    if (errors.length) return { ok: false, errors, baseline };
  }
  const beforeCoverage = new Map(baseline.coverage.map(row => [gapKey(row), row]));
  const afterCoverage = new Map(candidate.coverage.map(row => [gapKey(row), row]));
  const touched = new Map<string, Set<string>>();
  const afterEntries = new Map(candidatePlan.entries.map(row => [entryKey(row), row]));
  for (const row of plan.entries) {
    const next = afterEntries.get(entryKey(row));
    const beforeWork = new Map(row.assignments.map(item => [item.brandProcessId, assignedSignature(item)]));
    const afterWork = new Map(next?.assignments.map(item => [item.brandProcessId, assignedSignature(item)]) ?? []);
    for (const id of new Set([...beforeWork.keys(), ...afterWork.keys()])) {
      const key = gapKey({ date: row.date, brandProcessId: id });
      if (beforeWork.get(id) === afterWork.get(id) &&
          beforeCoverage.get(key)?.employees.includes(row.employeeId) === afterCoverage.get(key)?.employees.includes(row.employeeId)) continue;
      const people = touched.get(key) ?? new Set<string>();
      people.add(row.employeeId);
      touched.set(key, people);
      mutation.affectedEmployees.add(row.employeeId);
      mutation.affectedDates.add(row.date);
    }
  }
  for (const key of new Set([...beforeCoverage.keys(), ...afterCoverage.keys()])) {
    const before = beforeCoverage.get(key);
    const after = afterCoverage.get(key);
    if (before?.required === after?.required && before?.isOpen === after?.isOpen &&
        keyOf(...(before?.employees ?? [])) === keyOf(...(after?.employees ?? []))) continue;
    if (!touched.has(key)) touched.set(key, new Set());
    mutation.affectedDates.add((after ?? before)!.date);
  }
  const affectedResponsibilities: ImpactReport["affectedResponsibilities"] = [...touched].sort(([a], [b]) => compare(a, b)).map(([key, employees]) => {
    const before = beforeCoverage.get(key);
    const after = afterCoverage.get(key);
    const [date, brandProcessId] = JSON.parse(key) as [string, string];
    return { date, brandProcessId, brandId: (after ?? before)?.brandId, processId: (after ?? before)?.processId,
      before, after, employeeIds: [...employees].sort(compare) };
  });

  const gaps = affectedResponsibilities.filter(item => (item.after?.deficit ?? 0) > (item.before?.deficit ?? 0));
  // Charge every gap, authorization inspected and combined application across the
  // request. Larger rosters get fewer whole-plan validation trials.
  const search = { limit: Math.min(48, Math.max(1, Math.floor(96000 /
    (candidatePlan.entries.length + candidate.coverage.length || 1)))), used: 0, limited: false };
  const backups: ImpactReport["backups"] = [];
  let resolution = candidatePlan;
  let resolutionReport = candidate;
  const selections: BackupSelection[] = [];
  if (suggestBackups) {
    for (const gap of gaps) {
      if (!reserveSearch(search)) break;
      yield;
      const options = yield* recommendSteps(gap, candidatePlan, candidateContext, candidate, search);
      backups.push(options);
      if (search.limited) break;
      if (mutation.needsAcknowledgement) continue;
      while (true) {
        const current = resolutionReport.coverage.find(row => gapKey(row) === gapKey(gap));
        if (!current || current.deficit <= (gap.before?.deficit ?? 0)) break;
        const ranked = resolution === candidatePlan ? options :
          yield* recommendSteps(gap, resolution, candidateContext, resolutionReport, search);
        const next = ranked.candidates[0];
        if (search.limited || !next || !reserveSearch(search, 2)) break;
        yield;
        const selection = { employeeId: next.employeeId, date: gap.date, brandProcessId: gap.brandProcessId };
        const applied = applyPreparedBackups(resolution, [selection], candidateContext, true);
        if (!applied.ok) break;
        selections.push(selection);
        resolution = applied.plan;
        resolutionReport = applied.validation;
      }
      if (search.limited) break;
    }
  }
  return { ok: true, impact: {
    baseline, candidate, ...diffConflicts(baseline.conflicts, candidate.conflicts),
    candidatePlan, candidateInput: candidateContext.input, affectedResponsibilities,
    affectedEmployees: [...mutation.affectedEmployees].sort(compare), affectedDates: [...mutation.affectedDates].sort(compare),
    search, backups, proposedResolution: { plan: resolution, validation: resolutionReport, selections },
    expectedRevision: context.input.revision, requiresLockAcknowledgement: mutation.needsAcknowledgement,
  } };
}

export function simulateChange(...args: Parameters<typeof simulateChangeSteps>): ImpactResult {
  return finishSteps(simulateChangeSteps(...args));
}
