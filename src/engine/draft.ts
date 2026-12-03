import { fixedOff } from "./availability";
import { compare, keyOf } from "./conflicts";
import { matchingAllocation, toAssignment } from "./constraints";
import { monday } from "./dates";
import { assignmentBlock, fillDay } from "./fill";
import type { DayContext, Prepared } from "./input";
import { baselineIndex, canonicalPlan, dutyKey, entryKey, fullyLocked, immutableGuard, reconcileReleases, statusLocked } from "./plan";
import type { Guard, PlannedStatus, PrimaryRelease, RosterEntry, RosterPlan, SearchDiagnostics } from "./types";

export interface Draft {
  context: Prepared;
  rows: Map<string, Map<string, RosterEntry>>;
  guards: Map<string, Guard>;
  baseline: Map<string, RosterEntry>;
  releases: PrimaryRelease[];
  releaseKeys: Set<string>;
  baselineBackups: Map<string, Set<string>>;
}

export function initializeDraft(context: Prepared): Draft {
  const baseline = baselineIndex(context);
  const rows = new Map<string, Map<string, RosterEntry>>();
  const guards = new Map<string, Guard>();
  const releases = reconcileReleases(context.input.baseline?.releases ?? [], context);
  const baselineBackups = new Map<string, Set<string>>();
  for (const date of context.window.allDates) {
    const day = context.days.get(date)!;
    const target = context.dateSet.has(date);
    const dayRows = new Map<string, RosterEntry>();
    if (target) rows.set(date, dayRows);
    for (const [employeeId, person] of day.employees) {
      const key = keyOf(employeeId, date);
      const previous = baseline.get(key);
      const plannedStatus = fixedOff(person, date) ? "WEEKLY_OFF" :
        previous?.plannedStatus === "NON_WORKING" ? "NON_WORKING" : "WORKING";
      if (target) {
        if (previous && fullyLocked(previous, context.input.asOfDate)) {
          dayRows.set(employeeId, structuredClone(previous));
        } else {
          const preserved = previous?.assignments.filter(item => item.locked) ?? [];
          dayRows.set(employeeId, { date, employeeId, plannedStatus: previous && statusLocked(previous, context.input.asOfDate) ? previous.plannedStatus : plannedStatus,
            ...(previous?.locked ? { locked: true } : {}), assignments: structuredClone(preserved) });
          for (const item of previous?.assignments ?? []) {
            if (item.source !== "BACKUP" || item.locked) continue;
            const prior = baselineBackups.get(date) ?? new Set<string>();
            prior.add(keyOf(employeeId, item.allocationId));
            baselineBackups.set(date, prior);
          }
        }
      } else {
        const known = immutableGuard(context, employeeId, date);
        if (known) guards.set(key, { ...known });
        else if (date >= context.window.end) guards.set(key, { employeeId, date, plannedStatus, source: "PROVISIONAL" });
      }
    }
  }
  // Keep out-of-employment locked records for visible review if the caller's
  // revision context is inconsistent with its baseline.
  for (const row of baseline.values()) {
    const day = rows.get(row.date);
    if (day && !day.has(row.employeeId) && statusLocked(row, context.input.asOfDate)) day.set(row.employeeId, structuredClone(row));
  }
  return { context, rows, guards, baseline, releases, releaseKeys: new Set(releases.map(dutyKey)), baselineBackups };
}

export function readDraft(draft: Draft, employeeId: string, date: string): PlannedStatus | undefined {
  return draft.rows.get(date)?.get(employeeId)?.plannedStatus ?? draft.guards.get(keyOf(employeeId, date))?.plannedStatus;
}

export function writeDraft(draft: Draft, employeeId: string, date: string, status: PlannedStatus): void {
  const row = draft.rows.get(date)?.get(employeeId) ?? draft.guards.get(keyOf(employeeId, date));
  if (row) row.plannedStatus = status;
}

export function mutableStatus(draft: Draft, employeeId: string, date: string): boolean {
  const day = draft.context.days.get(date);
  const employee = day?.employees.get(employeeId);
  if (!employee || fixedOff(employee, date) || readDraft(draft, employeeId, date) === "NON_WORKING") return false;
  const key = keyOf(employeeId, date);
  const row = draft.rows.get(date)?.get(employeeId);
  if (row) return !statusLocked(draft.baseline.get(key), draft.context.input.asOfDate) && !row.locked &&
    !row.assignments.some(item => item.locked);
  return draft.guards.get(key)?.source === "PROVISIONAL" && date >= draft.context.window.end;
}

export function frozenRow(draft: Draft, row: RosterEntry): boolean {
  return fullyLocked(draft.baseline.get(entryKey(row)), draft.context.input.asOfDate);
}

export function materializePrimary(draft: Draft, day: DayContext, rows: Map<string, RosterEntry>): void {
  for (const row of rows.values()) {
    if (frozenRow(draft, row)) continue;
    const duties = (day.byEmployee.get(row.employeeId) ?? []).filter(item =>
      item.type === "PRIMARY" && !draft.releaseKeys.has(dutyKey({ ...row, brandProcessId: item.brandProcessId })));
    duties.sort((a, b) => compare(a.brandProcessId, b.brandProcessId));
    const previous = draft.baseline.get(entryKey(row));
    for (const item of duties) {
      const preserve = previous?.assignments.some(work => matchingAllocation(day, row.employeeId, work)?.id === item.id) ?? false;
      if (!assignmentBlock(day, row, item, false, preserve)) row.assignments.push(toAssignment(item));
    }
  }
}

export function fillDraftDay(draft: Draft, date: string, diagnostics: SearchDiagnostics): void {
  const week = monday(date);
  const loads = new Map<string, number>();
  for (const [day, rows] of draft.rows) {
    if (monday(day) !== week) continue;
    for (const row of rows.values()) {
      loads.set(row.employeeId, (loads.get(row.employeeId) ?? 0) + row.assignments.reduce((sum, item) => sum + item.cost, 0));
    }
  }
  fillDay(draft.context.days.get(date)!, draft.rows.get(date)!, {
    locked: row => frozenRow(draft, row), retain: draft.baselineBackups.get(date),
    weekLoad: id => loads.get(id) ?? 0, checked: () => { diagnostics.candidateChecks++; },
  });
}

export function toPlan(draft: Draft): RosterPlan {
  return canonicalPlan({ month: draft.context.input.month,
    entries: [...draft.rows.values()].flatMap(rows => [...rows.values()]), guards: [...draft.guards.values()], releases: draft.releases });
}

export function cloneDraft(draft: Draft, dates: string[]): Draft {
  const rows = new Map(draft.rows);
  const guards = new Map(draft.guards);
  for (const date of dates) {
    const day = rows.get(date);
    if (day) rows.set(date, structuredClone(day));
    else for (const [key, guard] of guards) if (guard.date === date) guards.set(key, { ...guard });
  }
  return { ...draft, rows, guards };
}
