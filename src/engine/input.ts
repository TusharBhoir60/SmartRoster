import { activeOn, calendarIndex, overrideKey, resolveCalendar, resolveDemand } from "./calendar";
import { byId, compare, conflict, groupBy, keyOf, sortedConflicts } from "./conflicts";
import { addDays, horizon, weekday } from "./dates";
import { employed, exclusions } from "./availability";
import { planningInputSchema } from "./schemas";
import type { Allocation, Configuration, Conflict, Demand, Employee, PlanningInput, RosterPlan } from "./types";
import type { ZodError } from "zod";

export function schemaConflicts(error: ZodError, scope: string): Conflict[] {
  return sortedConflicts(error.issues.map(issue => {
    const path = issue.path.join(".");
    return conflict("INVALID_CONFIGURATION", [scope, path, issue.code],
      `${scope}${path ? "." + path : ""}: ${issue.message}.`, ["Correct the indicated field."],
      { reasonCode: issue.code, relatedIds: [path] });
  }));
}

function normalizeConfiguration(input: Configuration): Configuration {
  return {
    employees: [...input.employees].sort(byId).map(employee => ({
      ...employee,
      fixedOffWeekdays: [...employee.fixedOffWeekdays].sort(),
      preferredOffWeekdays: [...employee.preferredOffWeekdays].sort(),
    })),
    pods: [...input.pods].sort(byId),
    brands: [...input.brands].sort(byId).map(brand => ({ ...brand, openWeekdays: brand.openWeekdays?.slice().sort() })),
    processes: [...input.processes].sort(byId),
    brandProcesses: [...input.brandProcesses].sort(byId),
    rules: [...input.rules].sort(byId).map(rule => ({ ...rule, openWeekdays: rule.openWeekdays?.slice().sort() ?? rule.openWeekdays })),
    overrides: [...input.overrides].sort((a, b) => compare(overrideKey(a), overrideKey(b))),
    holidays: [...input.holidays].sort((a, b) => compare(a.date, b.date)),
    availability: [...input.availability].sort(byId),
    allocations: [...input.allocations].sort(byId),
    incompatibleGroups: input.incompatibleGroups.map(([a, b]): [string, string] => a < b ? [a, b] : [b, a])
      .sort((a, b) => compare(keyOf(...a), keyOf(...b))),
  };
}

function checkConfiguration(config: Configuration, scope: string): Conflict[] {
  const issues: Conflict[] = [];
  const invalid = (ref: string, field: string, message: string) => issues.push(
    conflict("INVALID_CONFIGURATION", [scope, ref, field], message, ["Correct the configuration and try again."],
      { relatedIds: [ref], reasonCode: field }),
  );
  const unique = <T>(items: T[], name: string, key: (item: T) => string) => {
    for (const [value, group] of groupBy(items, key)) if (group.length > 1) invalid(value, name, `Duplicate ${name}: ${value}.`);
  };
  const intervals = <T extends { id: string; validFrom: string; validTo?: string | null }>(
    rows: T[], field: string, key: (item: T) => string,
  ) => {
    for (const [value, group] of groupBy(rows, key)) {
      group.sort((a, b) => compare(a.validFrom, b.validFrom) || byId(a, b));
      let latestEnd = "";
      for (const item of group) {
        if (item.validTo && item.validFrom >= item.validTo) invalid(item.id, field, `Empty or reversed ${field} range for ${item.id}.`);
        if (item.validFrom < latestEnd) invalid(value, field, `Overlapping ${field} ranges for ${value}.`);
        const end = item.validTo ?? "~";
        if (end > latestEnd) latestEnd = end;
      }
    }
  };

  for (const [name, rows] of Object.entries({
    employee: config.employees, pod: config.pods, brand: config.brands, process: config.processes,
    responsibility: config.brandProcesses, rule: config.rules, availability: config.availability, allocation: config.allocations,
  })) unique<{ id: string }>(rows, name + " ID", row => row.id);
  unique(config.overrides, "date override", overrideKey);
  unique(config.holidays, "holiday date", row => row.date);
  unique(config.incompatibleGroups, "incompatible groups", row => keyOf(...row));
  unique(config.availability.filter(row => row.active), "active availability event",
    row => keyOf(row.employeeId, row.type, row.startDate, row.endDateExclusive));

  const employees = new Map(config.employees.map(item => [item.id, item]));
  const pods = new Set(config.pods.map(item => item.id));
  const responsibility = new Map(config.brandProcesses.map(item => [item.id, item]));
  const index = calendarIndex(config);
  for (const person of config.employees) {
    if (!pods.has(person.podId)) invalid(person.id, "podId", `Unknown pod for ${person.id}.`);
    if (person.employmentTo && person.employmentFrom >= person.employmentTo) invalid(person.id, "employment", `Invalid employment range for ${person.id}.`);
    const firstMonday = addDays(person.employmentFrom, (8 - weekday(person.employmentFrom)) % 7);
    const hasFullWeek = !person.employmentTo || addDays(firstMonday, 7) <= person.employmentTo;
    if (hasFullWeek && person.fixedOffWeekdays.length > person.weeklyOffCount) {
      invalid(person.id, "fixedOffWeekdays", `Fixed offs exceed the weekly target for ${person.id}.`);
    }
    unique(person.fixedOffWeekdays, `fixed weekday for ${person.id}`, String);
    unique(person.preferredOffWeekdays, `preferred weekday for ${person.id}`, String);
  }
  for (const pod of config.pods) {
    if (pod.leadEmployeeId && employees.get(pod.leadEmployeeId)?.podId !== pod.id) {
      invalid(pod.id, "leadEmployeeId", `Lead must belong to pod ${pod.id}.`);
    }
  }
  for (const brand of config.brands) unique(brand.openWeekdays ?? [], `open weekday for ${brand.id}`, String);
  intervals(config.brands, "brand", row => row.id);
  intervals(config.brandProcesses, "brand process", row => keyOf(row.brandId, row.processId));
  intervals(config.rules, "coverage rule", row => row.brandProcessId);
  intervals(config.allocations, "allocation", row => keyOf(row.employeeId, row.brandProcessId));
  for (const row of config.brandProcesses) {
    if (!index.brands.has(row.brandId) || !index.processes.has(row.processId)) invalid(row.id, "brandProcess", `Unknown brand or process for ${row.id}.`);
  }
  for (const row of config.rules) {
    if (!responsibility.has(row.brandProcessId)) invalid(row.id, "brandProcessId", `Unknown responsibility for rule ${row.id}.`);
    unique(row.openWeekdays ?? [], `open weekday for rule ${row.id}`, String);
  }
  const responsibilitiesByBrand = groupBy(config.brandProcesses, row => row.brandId);
  for (const row of config.overrides) {
    const id = overrideKey(row);
    const brand = index.brands.get(row.brandId);
    const target = row.brandProcessId ? responsibility.get(row.brandProcessId) : undefined;
    if (!brand || (row.brandProcessId && target?.brandId !== row.brandId)) {
      invalid(id, "overrideScope", `Unknown or mismatched override scope ${id}.`);
      continue;
    }
    if (row.minimum === undefined && row.isOpen === undefined) invalid(id, "overrideFields", `Date override ${id} must change at least one field.`);
    const active = activeOn(row.date, brand) ? (target ? [target] : responsibilitiesByBrand.get(row.brandId) ?? [])
      .filter(item => activeOn(row.date, item) && index.processes.get(item.processId)?.active !== false) : [];
    const affected = active.length ? active : [target];
    if (affected.some(item => resolveCalendar(index, brand, row.date, item).closedPositiveOverride)) {
      invalid(id, "minimumOnClosedDate", `Positive date minimum on a closed responsibility for ${id}. Explicitly open it or remove the minimum.`);
    }
  }
  for (const row of config.allocations) {
    if (!employees.has(row.employeeId) || !responsibility.has(row.brandProcessId)) invalid(row.id, "allocationScope", `Unknown employee or responsibility for allocation ${row.id}.`);
    const start = row.exclusiveStartMinute;
    const end = row.exclusiveEndMinute;
    if ((start == null) !== (end == null) || (start != null && end != null && start >= end)) {
      invalid(row.id, "exclusiveWindow", `Allocation ${row.id} requires a positive, same-day exclusive window.`);
    }
  }
  for (const row of config.availability) {
    if (!employees.has(row.employeeId) || row.startDate >= row.endDateExclusive) invalid(row.id, "availability", `Invalid availability scope or range for ${row.id}.`);
  }
  const usedGroups = new Set(config.allocations.map(row => row.incompatibilityGroup));
  for (const [a, b] of config.incompatibleGroups) {
    if (a === b || !usedGroups.has(a) || !usedGroups.has(b)) invalid(keyOf(a, b), "incompatibleGroups",
      "Incompatible group pairs must refer to two different groups used by configured allocations.");
  }
  return sortedConflicts(issues);
}

function indexConfiguration(config: Configuration) {
  return {
    ...calendarIndex(config),
    employees: new Map(config.employees.map(employee => [employee.id, employee])),
    allocations: groupBy(config.allocations, item => item.brandProcessId),
    availability: groupBy(config.availability, item => item.employeeId),
    incompatibleGroups: new Set(config.incompatibleGroups.map(item => keyOf(...item))),
    responsibilities: config.brandProcesses,
  };
}

export interface DayContext {
  date: string;
  employees: Map<string, Employee>;
  exclusions: Map<string, string[]>;
  demand: Map<string, Demand>;
  allocations: Map<string, Allocation>;
  byEmployee: Map<string, Allocation[]>;
  byResponsibility: Map<string, Allocation[]>;
  incompatibleGroups: Set<string>;
}

export function prepareInput(value: unknown, baseline?: RosterPlan) {
  const parsed = planningInputSchema.safeParse(value);
  if (!parsed.success) return { ok: false as const, conflicts: schemaConflicts(parsed.error, "input") };
  if (baseline !== undefined) {
    const supplied = planningInputSchema.safeParse({ ...parsed.data, baseline });
    if (!supplied.success) return { ok: false as const, conflicts: schemaConflicts(supplied.error, "input") };
    parsed.data.baseline = supplied.data.baseline;
  }
  const config = normalizeConfiguration(parsed.data);
  const historical = parsed.data.historical && normalizeConfiguration(parsed.data.historical);
  const input: PlanningInput = { ...parsed.data, ...config, historical };
  const issues = [...checkConfiguration(config, "current"), ...(historical ? checkConfiguration(historical, "historical") : [])];
  if ((!config.employees.length && !historical?.employees.length) || !config.pods.length || !config.brands.length || !config.processes.length) {
    issues.push(conflict("INVALID_CONFIGURATION", ["master"], "Set up employees, pods, brands and processes before generating a roster.", ["Complete the master data."]));
  }
  const maxStreak = Math.max(1, ...[...config.employees, ...(historical?.employees ?? [])].map(employee => employee.maxConsecutiveWorkDays));
  const window = horizon(input.month, maxStreak);
  const current = indexConfiguration(config);
  const past = historical && input.baseline ? indexConfiguration(historical) : undefined;
  const days = new Map<string, DayContext>();
  const dateSet = new Set(window.dates);
  const allDateSet = new Set(window.allDates);
  for (const date of window.allDates) {
    const index = past && date < input.asOfDate ? past : current;
    const employees = new Map([...index.employees].filter(([, employee]) => employed(employee, date)));
    const reasons = new Map([...employees].map(([id, employee]) =>
      [id, exclusions(employee, date, index.holidays.has(date), index.availability.get(id) ?? [])]));
    const demand = new Map<string, Demand>();
    const dayAllocations: Allocation[] = [];
    if (dateSet.has(date)) {
      for (const item of index.responsibilities) {
        const spec = resolveDemand(index, item, date);
        if (!spec) continue;
        demand.set(item.id, spec);
        for (const allocation of index.allocations.get(item.id) ?? []) {
          if (employees.has(allocation.employeeId) && activeOn(date, allocation)) dayAllocations.push(allocation);
        }
      }
    }
    days.set(date, { date, employees, exclusions: reasons, demand,
      allocations: new Map(dayAllocations.map(row => [row.id, row])),
      byEmployee: groupBy(dayAllocations, row => row.employeeId),
      byResponsibility: groupBy(dayAllocations, row => row.brandProcessId),
      incompatibleGroups: index.incompatibleGroups });
  }
  const guards = new Map<string, PlanningInput["guards"][number]>();
  for (const guard of input.guards) {
    const key = keyOf(guard.employeeId, guard.date);
    if (guards.has(key) || !allDateSet.has(guard.date) || (dateSet.has(guard.date) && guard.source !== "PROVISIONAL") || !days.get(guard.date)?.employees.has(guard.employeeId)) {
      issues.push(conflict("INVALID_CONFIGURATION", ["guard", key], `Duplicate or out-of-scope guard for ${guard.employeeId} on ${guard.date}.`,
        ["Provide one guard per employed employee and date. Only provisional reservations may be supplied as target-month preferences."], { date: guard.date, employeeId: guard.employeeId }));
    }
    guards.set(key, guard);
  }
  if (input.baseline && input.baseline.month !== input.month) {
    issues.push(conflict("INVALID_CONFIGURATION", ["baseline", "month"], "Baseline month does not match the planning month.", ["Choose a baseline for this month."]));
  }
  if (input.baseline) {
    const duplicates = [...groupBy(input.baseline.entries, row => keyOf(row.employeeId, row.date)).entries()].filter(([, group]) => group.length > 1);
    for (const [id] of duplicates) issues.push(conflict("INVALID_CONFIGURATION", ["baseline", id],
      `Duplicate baseline entry ${id}.`, ["Load an unambiguous baseline."]));
  }
  const potentialDemand = [...days.values()].flatMap(day => [...day.demand.values()]).filter(item => item.required > 0)
    .reduce((total, item) => total + item.required, 0);
  if (!Number.isSafeInteger(potentialDemand)) issues.push(conflict("INVALID_CONFIGURATION", ["demand", "total"],
    "Total demand exceeds the safe integer range.", ["Reduce the configured minimums."]));
  if (issues.length) return { ok: false as const, conflicts: sortedConflicts(issues) };

  return { ok: true as const, input, window, days, guards, dateSet, allDateSet,
    people: [...new Set([...days.values()].flatMap(day => [...day.employees.keys()]))].sort(compare),
    budget: {
      maxDepth: input.budget?.maxDepth ?? 2,
      maxPerConflict: input.budget?.maxPerConflict ?? 100,
      maxStates: input.budget?.maxStates ?? 5000,
    } };
}

export type Prepared = Extract<ReturnType<typeof prepareInput>, { ok: true }>;
