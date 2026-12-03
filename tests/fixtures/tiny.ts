import type { Allocation, Employee, PlanningInput } from "../../src/engine";
import { addDays, horizon, weekday } from "../../src/engine/dates";

export const target = "2026-12-16";
export const next = "2026-12-17";
export const week = "2026-12-14";
export const sunday = "2026-12-20";

export function employee(id: string, options: Partial<Employee> = {}): Employee {
  return {
    id, name: id, podId: "pod", employmentFrom: target, employmentTo: next, dailyCapacity: 100,
    weeklyOffCount: 0, fixedOffWeekdays: [], preferredOffWeekdays: [], maxConsecutiveWorkDays: 14, holidaysOff: false, ...options,
  };
}

export function allocation(employeeId: string, brandProcessId: string, cost = 100,
  type: Allocation["type"] = "PRIMARY", options: Partial<Allocation> = {}): Allocation {
  return { id: employeeId + "-" + brandProcessId, employeeId, brandProcessId, type, cost, validFrom: "2026-11-01", ...options };
}

export function tiny(ids: string[] = ["A"], responsibilities: string[] = ["X"]): PlanningInput {
  return {
    month: "2026-12", asOfDate: "2026-12-01", revision: 7,
    employees: ids.map(id => employee(id)), pods: [{ id: "pod", name: "Pod" }],
    brands: responsibilities.map(id => ({ id, name: id, validFrom: target, validTo: next, mode: "ALL_DAYS", minimum: 1 })),
    processes: [{ id: "CS", name: "Customer Support" }],
    brandProcesses: responsibilities.map(id => ({ id, brandId: id, processId: "CS", validFrom: "2026-11-01" })),
    allocations: [], rules: [], overrides: [], availability: [], guards: [], holidays: [], incompatibleGroups: [],
  };
}

export function openDuring(input: PlanningInput, start: string, end: string) {
  input.brands = input.brands.map(brand => ({ ...brand, validFrom: start, validTo: end }));
}

export function guardContext(input: PlanningInput, preferred: Record<string, number> = {}) {
  const window = horizon(input.month, Math.max(...input.employees.map(person => person.maxConsecutiveWorkDays)));
  for (const date of window.allDates.filter(date => date < window.start)) {
    for (const person of input.employees) {
      if (date < person.employmentFrom || (person.employmentTo && date >= person.employmentTo)) continue;
      const off = preferred[person.id] ?? person.fixedOffWeekdays[0];
      input.guards.push({ employeeId: person.id, date, source: "KNOWN",
        plannedStatus: off === weekday(date) ? "WEEKLY_OFF" : "WORKING" });
    }
  }
}

export function leave(employeeId: string, date: string) {
  return { id: "leave-" + employeeId + "-" + date, employeeId, startDate: date, endDateExclusive: addDays(date, 1),
    type: "LEAVE" as const, active: true };
}
