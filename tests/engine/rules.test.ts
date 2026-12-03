import { describe, expect, it } from "vitest";
import { auditFeasibility, generateRoster, prepareInput, validateRoster } from "../../src/engine";
import type { PlanningInput, RosterPlan } from "../../src/engine";
import { exclusions, weeklyOffTarget } from "../../src/engine/availability";
import { addDays, daysBetween, weekday } from "../../src/engine/dates";
import { allocation, employee, guardContext, leave, next, openDuring, sunday, target, tiny, week } from "../fixtures/tiny";

function demand(input: PlanningInput, date: string, id: string) {
  const context = prepareInput(input);
  if (!context.ok) throw new Error(JSON.stringify(context.conflicts));
  return context.days.get(date)?.demand.get(id);
}
function planFor(input: PlanningInput): RosterPlan {
  const plan = generateRoster(input).plan;
  if (!plan) throw new Error("Expected a draft");
  return plan;
}
const dateKey = (date: string) => addDays(date, 1);

describe("calendar and configuration", () => {
  it("T03 keeps three operating modes and process calendars distinct from employee holidays", () => {
    const input = tiny(["A"], ["X", "Y", "Z"]);
    openDuring(input, "2026-12-01", "2027-01-01");
    input.brands[1].mode = "EXCEPT_HOLIDAYS";
    input.brands[2].mode = "EXCEPT_SUNDAYS_HOLIDAYS";
    input.processes.push({ id: "NDR", name: "NDR" });
    input.brandProcesses.push({ id: "X-NDR", brandId: "X", processId: "NDR", validFrom: "2026-12-01" });
    input.rules.push({ id: "ndr", brandProcessId: "X-NDR", validFrom: "2026-12-01", mode: "EXCEPT_SUNDAYS_HOLIDAYS" });
    input.holidays.push({ date: target, label: "Holiday" });
    expect(["X", "Y", "Z", "X-NDR"].map(id => demand(input, sunday, id)?.required)).toEqual([1, 1, 0, 0]);
    expect(["X", "Y", "Z", "X-NDR"].map(id => demand(input, target, id)?.required)).toEqual([1, 0, 0, 0]);
    expect(exclusions(input.employees[0], target, true, [])).toEqual([]);
    input.employees[0].holidaysOff = true;
    expect(exclusions(input.employees[0], target, true, [])).toEqual(["EMPLOYEE_HOLIDAY"]);
    expect(demand(input, target, "X")).toMatchObject({ isOpen: true, required: 1 });
  });

  it("T04 resolves recurring and date precedence, and rejects ambiguous or closed positive overrides", () => {
    const input = tiny();
    openDuring(input, "2026-12-01", "2027-01-01");
    input.brands[0] = { ...input.brands[0], mode: "EXCEPT_SUNDAYS_HOLIDAYS", minimum: 1, weekdayMinimums: { "3": 2 } };
    input.rules = [{ id: "process", brandProcessId: "X", validFrom: "2026-12-01", weekdayMinimums: { "3": 4 } }];
    expect(demand(input, target, "X")?.required).toBe(4);
    expect(demand(input, next, "X")?.required).toBe(1);
    input.overrides.push({ brandId: "X", date: target, minimum: 5 });
    input.overrides.push({ brandId: "X", brandProcessId: "X", date: target, minimum: 6 });
    input.overrides.push({ brandId: "X", date: sunday, isOpen: true });
    expect(demand(input, target, "X")?.required).toBe(6);
    expect(demand(input, sunday, "X")).toMatchObject({ isOpen: true, required: 1 });
    input.overrides.push({ brandId: "X", brandProcessId: "X", date: sunday, isOpen: false, minimum: 2 });
    const closed = generateRoster(input);
    expect(closed.outcome).toBe("INVALID_INPUT");
    expect(closed.conflicts).toContainEqual(expect.objectContaining({ reasonCode: "minimumOnClosedDate" }));
    input.overrides.pop();
    input.overrides.push({ brandId: "X", brandProcessId: "X", date: target, minimum: 0 });
    expect(generateRoster(input).conflicts.some(conflict => conflict.reasonCode === "date override")).toBe(true);
    input.overrides.pop();
    input.rules.push({ id: "overlap", brandProcessId: "X", validFrom: "2026-12-15", minimum: 2 });
    expect(generateRoster(input).conflicts.some(conflict => conflict.reasonCode === "coverage rule")).toBe(true);
  });

  it("T05 distinguishes idle work, closed days and zero minimums without Cartesian demand", () => {
    const input = tiny(["A", "B"], ["X", "Y"]);
    input.processes.push({ id: "UNCONFIGURED", name: "Unconfigured" });
    input.brandProcesses.pop();
    input.brands[0].minimum = 0;
    input.allocations = [allocation("A", "X", 25)];
    const result = generateRoster(input);
    expect(result.outcome).toBe("FEASIBLE");
    expect(result.validation.metrics).toMatchObject({ requiredProcessDays: 0, headcountFulfillment: null, processDayFulfillment: null });
    expect(result.validation.coverage).toEqual([expect.objectContaining({ brandProcessId: "X", required: 0, actual: 1, isOpen: true })]);
    expect(result.plan?.entries).toContainEqual(expect.objectContaining({ employeeId: "B", plannedStatus: "WORKING", assignments: [] }));
    expect(generateRoster({ ...input, employees: [] }).outcome).toBe("INVALID_INPUT");
  });
});

describe("availability and working policies", () => {
  it("T08 preserves fixed off and displays coincident approved events independently", () => {
    const input = tiny(["A", "B"]);
    openDuring(input, sunday, dateKey(sunday));
    input.employees = [
      employee("A", { employmentFrom: week, employmentTo: dateKey(sunday), weeklyOffCount: 1, fixedOffWeekdays: [7], maxConsecutiveWorkDays: 6 }),
      employee("B", { employmentFrom: sunday, employmentTo: dateKey(sunday) }),
    ];
    input.allocations = [allocation("A", "X"), allocation("B", "X", 25, "BACKUP")];
    input.availability = [leave("A", sunday), { ...leave("A", sunday), id: "comp1", type: "COMP_OFF" },
      { ...leave("A", sunday), id: "holiday1", type: "EMPLOYEE_HOLIDAY" },
      { ...leave("B", sunday), id: "pending", active: false }];
    const result = generateRoster(input);
    expect(result.outcome).toBe("FEASIBLE");
    expect(result.plan?.entries.find(row => row.employeeId === "A" && row.date === sunday)).toMatchObject({
      plannedStatus: "WEEKLY_OFF", assignments: [],
    });
    expect(result.validation.coverage[0].employees).toEqual(["B"]);
    expect(exclusions(input.employees[0], sunday, false, input.availability.filter(event => event.employeeId === "A")))
      .toEqual(["COMP_OFF", "EMPLOYEE_HOLIDAY", "LEAVE"]);
    const invalid = structuredClone(result.plan!);
    const shifted = invalid.entries.find(row => row.employeeId === "A" && row.date === sunday)!;
    shifted.plannedStatus = "WORKING";
    shifted.assignments = [{ allocationId: "A-X", brandProcessId: "X", source: "PRIMARY", cost: 100 }];
    const availabilityWithoutLeave = { ...input, availability: [] };
    const report = validateRoster(invalid, availabilityWithoutLeave);
    expect(report.coverage[0].employees).toEqual(["B"]);
    expect(report.conflicts).toContainEqual(expect.objectContaining({ code: "AVAILABILITY_CLASH", employeeId: "A" }));
  });

  it("T09 gives min-two coverage priority over three Sunday preferences", () => {
    const input = tiny(["A", "B", "C"]);
    openDuring(input, week, dateKey(sunday));
    input.brands[0].minimum = 2;
    input.employees = input.employees.map(person => ({ ...person, employmentFrom: week, employmentTo: dateKey(sunday),
      weeklyOffCount: 1, preferredOffWeekdays: [7] }));
    input.allocations = input.employees.map(person => allocation(person.id, "X", 30));
    const result = generateRoster(input);
    expect(result.outcome).toBe("FEASIBLE");
    const offs = result.plan!.entries.filter(row => row.plannedStatus === "WEEKLY_OFF");
    expect(offs).toHaveLength(3);
    expect(new Set(offs.map(row => row.date)).size).toBe(3);
    expect(result.conflicts.filter(item => item.code === "PREFERENCE_VIOLATION")).toHaveLength(2);
  });

  it("T10 finds the 12-day streak and distinguishes incomplete and provisional boundary context", () => {
    const input = tiny();
    input.brands[0].minimum = 0;
    input.employees[0] = employee("A", { employmentFrom: "2026-11-25", employmentTo: null,
      weeklyOffCount: 1, maxConsecutiveWorkDays: 6 });
    guardContext(input, { A: 1 });
    const good = generateRoster(input);
    expect(good.outcome, JSON.stringify(good.conflicts.filter(item => item.severity === "ERROR"))).toBe("FEASIBLE");
    expect(good.conflicts.some(item => item.code === "BOUNDARY_PROVISIONAL")).toBe(true);

    const broken = structuredClone(good.plan!);
    for (const row of broken.entries.filter(item => item.date >= "2026-12-07" && item.date <= "2026-12-20")) {
      row.plannedStatus = ["2026-12-07", "2026-12-20"].includes(row.date) ? "WEEKLY_OFF" : "WORKING";
    }
    const errors = validateRoster(broken, input).conflicts.filter(item => item.code === "CONSECUTIVE_WORK_LIMIT");
    expect(errors.some(item => item.relatedIds?.join() === "2026-12-08,2026-12-14")).toBe(true);
    expect(errors.some(item => item.relatedIds?.join() === "2026-12-13,2026-12-19")).toBe(true);

    const missing = generateRoster({ ...input, guards: [] });
    expect(missing.outcome).toBe("INCOMPLETE_CONTEXT");
    expect(missing.validation.boundaryComplete).toBe(false);
    const forged = structuredClone(good.plan!);
    expect(validateRoster(forged, { ...input, guards: [] }).publishable).toBe(false);
    const tooMany = structuredClone(good.plan!);
    for (const guard of tooMany.guards.filter(item => item.date >= "2027-01-05")) guard.plannedStatus = "WEEKLY_OFF";
    expect(validateRoster(tooMany, input).conflicts).toContainEqual(expect.objectContaining({
      code: "WEEKLY_OFF_VIOLATION", weekStart: "2027-01-04", required: 1,
    }));
    const endsMidweek = { ...input, employees: [{ ...input.employees[0], employmentTo: "2027-01-07" }] };
    const partial = generateRoster(endsMidweek);
    expect(partial.outcome).toBe("UNRESOLVED");
    expect(partial.proofs).toEqual([]);
    expect(partial.plan?.guards.filter(item => item.date >= "2027-01-04").every(item => item.plannedStatus === "WORKING")).toBe(true);
    const locked = structuredClone(input);
    const boundary = good.plan!.guards.find(item => item.date === "2027-01-01")!;
    locked.guards.push({ ...boundary, source: "PUBLISHED" });
    const regenerated = generateRoster(locked);
    expect(regenerated.plan?.guards).toContainEqual({ ...boundary, source: "PUBLISHED" });
    const changed = structuredClone(regenerated.plan!);
    const guard = changed.guards.find(item => item.date === "2027-01-01")!;
    guard.plannedStatus = guard.plannedStatus === "WORKING" ? "WEEKLY_OFF" : "WORKING";
    expect(validateRoster(changed, locked).conflicts.some(item => item.code === "LOCK_VIOLATION")).toBe(true);
  });

  it("T10 reuses a prior provisional target date as a preference and keeps it out of the guard rows", () => {
    const input = tiny();
    input.brands[0].minimum = 0;
    input.employees[0] = employee("A", { employmentFrom: week, employmentTo: dateKey(sunday), weeklyOffCount: 1 });
    const reserved = "2026-12-18";
    input.guards.push({ employeeId: "A", date: reserved, plannedStatus: "WEEKLY_OFF", source: "PROVISIONAL" });
    const result = generateRoster(input);
    expect(result.outcome).toBe("FEASIBLE");
    expect(result.plan?.entries.find(row => row.date === reserved)?.plannedStatus).toBe("WEEKLY_OFF");
    expect(result.plan?.guards).toEqual([]);
  });

  it("T11 uses full employment weeks across month boundaries and the exact partial-week convention", () => {
    const input = tiny();
    input.brands[0].minimum = 0;
    const partial = employee("A", { employmentFrom: target, employmentTo: dateKey(sunday), weeklyOffCount: 1, fixedOffWeekdays: [7] });
    expect(weeklyOffTarget(partial, week)).toBe(1);
    expect(weeklyOffTarget({ ...partial, fixedOffWeekdays: [] }, week)).toBe(0);
    input.employees[0] = employee("A", { employmentFrom: "2026-11-30", employmentTo: "2026-12-07",
      weeklyOffCount: 1, fixedOffWeekdays: [1] });
    guardContext(input);
    input.availability = [{ ...leave("A", "2026-11-30"), endDateExclusive: "2026-12-07" }];
    const result = generateRoster(input);
    expect(result.outcome).toBe("FEASIBLE");
    expect(result.plan?.entries).toHaveLength(6);
    expect(result.plan?.entries.every(row => row.plannedStatus === "WORKING")).toBe(true);
    expect(result.plan?.guards).toContainEqual({ employeeId: "A", date: "2026-11-30", plannedStatus: "WEEKLY_OFF", source: "KNOWN" });
    input.employees[0] = partial;
    input.guards = [];
    expect(planFor(input).entries.filter(row => row.plannedStatus === "WEEKLY_OFF").map(row => weekday(row.date))).toEqual([7]);
  });

  it("T12 proves a flexible entitlement shortage for a whole seven-day operating week", () => {
    const input = tiny();
    openDuring(input, week, dateKey(sunday));
    input.employees[0] = employee("A", { employmentFrom: week, employmentTo: dateKey(sunday), weeklyOffCount: 1, maxConsecutiveWorkDays: 6 });
    input.allocations = [allocation("A", "X", 40)];
    const result = generateRoster(input);
    expect(result.outcome).toBe("PROVEN_INFEASIBLE");
    expect(result.proofs).toEqual([expect.objectContaining({ kind: "WEEKLY_OFF_BOUND", required: 7, bound: 6, deficit: 1 })]);
    expect(result.plan?.entries.filter(row => row.plannedStatus === "WEEKLY_OFF")).toHaveLength(1);

    const backup = employee("B", { employmentFrom: week, employmentTo: dateKey(sunday), weeklyOffCount: 1, maxConsecutiveWorkDays: 6 });
    input.employees.push(backup);
    input.allocations.push(allocation("B", "X", 40, "BACKUP"));
    expect(auditFeasibility(input).proofs).toEqual([]);
    expect(generateRoster(input).outcome).toBe("FEASIBLE");
  });

  it("T27 does not count an employment gap as working history", () => {
    const input = tiny();
    input.brands[0].minimum = 0;
    input.employees[0] = employee("A", { employmentFrom: "2026-12-30", employmentTo: "2027-01-02", maxConsecutiveWorkDays: 3 });
    expect(daysBetween("2026-12-30", "2027-01-02")).toHaveLength(3);
    const result = generateRoster(input);
    expect(result.outcome).toBe("FEASIBLE");
    expect(result.validation.boundaryComplete).toBe(true);
    expect(result.plan?.entries.map(row => row.date)).toEqual(["2026-12-30", "2026-12-31"]);
  });
});
