import { addDays, daysBetween } from "./dates";
import { compare, groupBy, keyOf } from "./conflicts";
import { effectiveWorking, employed, fixedOff, weeklyOffTarget } from "./availability";
import type { Prepared } from "./input";
import type { Assignment, PlannedStatus, PrimaryRelease, RosterEntry, RosterPlan } from "./types";

export const entryKey = (row: { employeeId: string; date: string }) => keyOf(row.employeeId, row.date);
export const dutyKey = (row: { employeeId: string; date: string; brandProcessId: string }) =>
  keyOf(row.employeeId, row.date, row.brandProcessId);
export const gapKey = (row: { date: string; brandProcessId: string }) => keyOf(row.date, row.brandProcessId);
export const compareDays = (a: { date: string; employeeId: string }, b: { date: string; employeeId: string }) =>
  compare(a.date, b.date) || compare(a.employeeId, b.employeeId);
export const compareAssignments = (a: Assignment, b: Assignment) =>
  compare(a.brandProcessId, b.brandProcessId) || compare(a.allocationId, b.allocationId);
export function canonicalPlan(plan: RosterPlan): RosterPlan {
  return {
    month: plan.month,
    entries: plan.entries.map(entry => ({ ...entry, assignments: entry.assignments.slice().sort(compareAssignments) })).sort(compareDays),
    guards: plan.guards.slice().sort(compareDays),
    releases: plan.releases.slice().sort((a, b) => compareDays(a, b) || compare(a.brandProcessId, b.brandProcessId)),
  };
}

// A release is an exception to an effective primary authorization. Keep
// historical releases and leave malformed references for the validator.
export function reconcileReleases(releases: PrimaryRelease[], context: Prepared): PrimaryRelease[] {
  if (!releases.length) return [];
  const people = new Set(context.input.employees.map(row => row.id));
  const duties = new Set(context.input.brandProcesses.map(row => row.id));
  const grouped = groupBy(releases, dutyKey);
  return releases.filter(row => {
    if (grouped.get(dutyKey(row))!.length > 1 || row.date < context.input.asOfDate || !context.dateSet.has(row.date) ||
        !people.has(row.employeeId) || !duties.has(row.brandProcessId)) return true;
    return context.days.get(row.date)?.byEmployee.get(row.employeeId)?.some(
      allocation => allocation.type === "PRIMARY" && allocation.brandProcessId === row.brandProcessId);
  });
}

export function baselineIndex(context: Prepared) {
  return new Map(context.input.baseline?.entries.map(row => [entryKey(row), row]) ?? []);
}

export function fullyLocked(row: RosterEntry | undefined, asOfDate: string): boolean {
  return Boolean(row && row.date < asOfDate);
}

export function statusLocked(row: RosterEntry | undefined, asOfDate: string): boolean {
  return fullyLocked(row, asOfDate) || Boolean(row?.locked || row?.assignments.some(assignment => assignment.locked));
}

export function immutableGuard(context: Prepared, employeeId: string, date: string) {
  const guard = context.guards.get(keyOf(employeeId, date));
  return guard?.source !== "PROVISIONAL" ? guard : undefined;
}

export function assignedSignature(assignment: Assignment): string {
  return keyOf(assignment.brandProcessId, assignment.allocationId, assignment.source, assignment.cost, Number(Boolean(assignment.locked)));
}

export type StatusReader = (employeeId: string, date: string) => PlannedStatus | undefined;

export function weekPolicy(context: Prepared, employeeId: string, week: string) {
  const employedDates = daysBetween(week, addDays(week, 7)).filter(date => context.days.get(date)?.employees.has(employeeId));
  const lastDate = employedDates.at(-1);
  const policy = lastDate && context.days.get(lastDate)?.employees.get(employeeId);
  const fixed = employedDates.filter(date => {
    const employee = context.days.get(date)?.employees.get(employeeId);
    return employee && fixedOff(employee, date);
  });
  return {
    dates: employedDates,
    fixed,
    target: Math.max(fixed.length, Math.floor(employedDates.length * (policy ? policy.weeklyOffCount : 0) / 7)),
    preferred: policy ? policy.preferredOffWeekdays : [],
  };
}

export function outerGuardLimit(context: Prepared, id: string, week: string): number | undefined {
  if (week <= context.window.weeks.at(-1)!) return;
  const dates = daysBetween(week, addDays(week, 7));
  const person = dates.map(date => context.days.get(date)?.employees.get(id)).find(Boolean);
  if (!person) return 0;
  const fixedOutsideGuard = dates.filter(date => !context.allDateSet.has(date) && employed(person, date) && fixedOff(person, date)).length;
  return weeklyOffTarget(person, week) - fixedOutsideGuard;
}

export function workingOn(context: Prepared, employeeId: string, date: string, read: StatusReader): boolean {
  const day = context.days.get(date);
  return Boolean(day?.employees.has(employeeId)) && effectiveWorking(read(employeeId, date), day?.exclusions.get(employeeId) ?? []);
}

export function workWindows(context: Prepared, employeeId: string): { start: string; end: string; limit: number; dates: string[] }[] {
  const windows = [];
  for (const end of context.window.allDates) {
    const employee = context.days.get(end)?.employees.get(employeeId);
    if (!employee) continue;
    const limit = employee.maxConsecutiveWorkDays;
    const start = addDays(end, -limit);
    if (start < context.window.guardStart || end < context.window.start || start >= context.window.end) continue;
    windows.push({ start, end, limit, dates: daysBetween(start, addDays(end, 1)) });
  }
  return windows;
}
