import { daysBetween, addDays, weekday } from "./dates";
import type { BusinessDate } from "./dates";
import type { Availability, Employee, PlannedStatus } from "./types";

export function employed(employee: Employee, date: BusinessDate): boolean {
  return employee.employmentFrom <= date && (!employee.employmentTo || date < employee.employmentTo);
}

export function fixedOff(employee: Employee, date: BusinessDate): boolean {
  return employee.fixedOffWeekdays.includes(weekday(date));
}

export function weeklyOffTarget(employee: Employee, weekStart: BusinessDate): number {
  const activeDates = daysBetween(weekStart, addDays(weekStart, 7)).filter(date => employed(employee, date));
  const fixed = activeDates.filter(date => fixedOff(employee, date)).length;
  return Math.max(fixed, Math.floor(activeDates.length * employee.weeklyOffCount / 7));
}

export function exclusions(employee: Employee, date: BusinessDate, holiday: boolean, events: readonly Availability[]): string[] {
  const reasons = events
    .filter(event => event.active && event.startDate <= date && date < event.endDateExclusive)
    .map(event => event.type);
  if (holiday && employee.holidaysOff) reasons.push("EMPLOYEE_HOLIDAY");
  return [...new Set(reasons)].sort();
}

export function effectiveWorking(status: PlannedStatus | undefined, reasons: readonly string[]): boolean {
  return status === "WORKING" && reasons.length === 0;
}
