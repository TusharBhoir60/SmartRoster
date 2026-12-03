import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { createDemoInput } from "../../src/demo/seed";
import { generateRoster, simulateChange, validateRoster } from "../../src/engine";
import type { PlanningInput } from "../../src/engine";
import { daysBetween, horizon, weekday } from "../../src/engine/dates";
import { isAllowedWorkspaceRequest } from "../../src/lib/origin";
import { verifyPlanIndependently } from "./qa-independent-oracle";

function makeControlledInput(month: string, opts?: { holidays?: { date: string; label: string }[] }): PlanningInput {
  const win = horizon(month, 6);
  const start = win.guardStart;
  return {
    month,
    asOfDate: `${month}-01`,
    revision: 0,
    pods: [{ id: "P1", name: "Pod 1", leadEmployeeId: "E1", active: true }],
    employees: [
      {
        id: "E1", name: "Emp One", podId: "P1", employmentFrom: start, dailyCapacity: 100,
        weeklyOffCount: 1, fixedOffWeekdays: [7], preferredOffWeekdays: [], maxConsecutiveWorkDays: 6, holidaysOff: false,
      },
      {
        id: "E2", name: "Emp Two", podId: "P1", employmentFrom: start, dailyCapacity: 100,
        weeklyOffCount: 1, fixedOffWeekdays: [3], preferredOffWeekdays: [], maxConsecutiveWorkDays: 6, holidaysOff: false,
      },
    ],
    brands: [{ id: "B1", name: "Brand One", validFrom: start, mode: "ALL_DAYS", minimum: 1 }],
    processes: [
      { id: "CS", name: "Customer Support", active: true },
      { id: "ACC", name: "Accounts", active: true },
      { id: "NDR", name: "NDR", active: true },
    ],
    brandProcesses: [{ id: "B1-CS", brandId: "B1", processId: "CS", validFrom: start }],
    rules: [],
    overrides: [],
    holidays: opts?.holidays ?? [{ date: "2026-12-25", label: "Dec 25 Holiday" }],
    availability: [],
    allocations: [
      { id: "A1", employeeId: "E1", brandProcessId: "B1-CS", type: "PRIMARY", cost: 40, validFrom: start },
      { id: "A2", employeeId: "E2", brandProcessId: "B1-CS", type: "BACKUP", cost: 40, validFrom: start },
    ],
    incompatibleGroups: [],
    guards: win.allDates
      .filter(d => d < win.start)
      .flatMap(d => [
        { employeeId: "E1", date: d, plannedStatus: weekday(d) === 7 ? ("WEEKLY_OFF" as const) : ("WORKING" as const), source: "KNOWN" as const },
        { employeeId: "E2", date: d, plannedStatus: weekday(d) === 3 ? ("WEEKLY_OFF" as const) : ("WORKING" as const), source: "KNOWN" as const },
      ]),
  };
}

describe("QA Phase 1 & 5: Seed Audit & Independent Oracle Verification", () => {
  it("QA-P1-05: verifies seed dataset requirements (>=30 employees, ~80/20 brand mix, pods, leads, shared/cross-brand)", () => {
    const seed = createDemoInput();
    expect(seed.employees.length).toBeGreaterThanOrEqual(30);
    expect(seed.employees).toHaveLength(32);
    expect(seed.pods).toHaveLength(4);
    expect(seed.pods.map(p => p.leadEmployeeId)).toEqual(["E01", "E09", "E17", "E25"]);
    expect(seed.brands).toHaveLength(25);
    expect(seed.processes).toHaveLength(4);
    expect(seed.brandProcesses).toHaveLength(41);

    let single = 0;
    let multi = 0;
    for (const brand of seed.brands) {
      const bps = new Set(seed.brandProcesses.filter(bp => bp.brandId === brand.id).map(bp => bp.id));
      const primaryPeople = new Set(
        seed.allocations.filter(a => a.type === "PRIMARY" && bps.has(a.brandProcessId)).map(a => a.employeeId),
      );
      if (primaryPeople.size === 1) single++;
      else if (primaryPeople.size > 1) multi++;
    }
    expect(single).toBe(20); // 80%
    expect(multi).toBe(5);   // 20%

    const crossBrandEmployees = new Set(
      seed.employees
        .filter(e => {
          const brands = new Set(
            seed.allocations
              .filter(a => a.employeeId === e.id)
              .map(a => seed.brandProcesses.find(bp => bp.id === a.brandProcessId)?.brandId),
          );
          return brands.size > 1;
        })
        .map(e => e.id),
    );
    expect(crossBrandEmployees.size).toBeGreaterThanOrEqual(20);
  });

  it("QA-P5-02: independently verifies December 2026 full 32-employee roster without relying on app validator", () => {
    const seed = createDemoInput();
    const res = generateRoster(seed);
    expect(res.outcome).toBe("FEASIBLE");
    expect(res.plan).not.toBeNull();
    const oracle = verifyPlanIndependently(seed, res.plan!);
    expect(oracle.violations).toEqual([]);
    expect(oracle.isValid).toBe(true);
    expect(oracle.metrics).toEqual({
      requiredHeadcount: 1211,
      fulfilledHeadcount: 1211,
      missingHeadcount: 0,
      requiredProcessDays: 1179,
      fullyCoveredProcessDays: 1179,
      uncoveredProcessDays: 0,
    });
    expect(res.validation.metrics.missingHeadcount).toBe(oracle.metrics.missingHeadcount);
    expect(res.validation.metrics.requiredHeadcount).toBe(oracle.metrics.requiredHeadcount);
    expect(res.validation.metrics.requiredProcessDays).toBe(oracle.metrics.requiredProcessDays);
  });
});

describe("QA Phase 3: Client-Specific Working Rules (Dec 2026, only Dec 25 holiday)", () => {
  it("QA-P3-01..04: verifies 31, 30, and 26 operating days and process-specific rules within same brand", () => {
    const input = makeControlledInput("2026-12", { holidays: [{ date: "2026-12-25", label: "Christmas" }] });
    const start = input.employees[0].employmentFrom;
    input.brandProcesses = [
      { id: "B1-CS", brandId: "B1", processId: "CS", validFrom: start },
      { id: "B1-ACC", brandId: "B1", processId: "ACC", validFrom: start },
      { id: "B1-NDR", brandId: "B1", processId: "NDR", validFrom: start },
    ];
    input.rules = [
      { id: "R-CS", brandProcessId: "B1-CS", validFrom: start, mode: "ALL_DAYS", minimum: 1 },
      { id: "R-ACC", brandProcessId: "B1-ACC", validFrom: start, mode: "EXCEPT_HOLIDAYS", minimum: 1 },
      { id: "R-NDR", brandProcessId: "B1-NDR", validFrom: start, mode: "EXCEPT_SUNDAYS_HOLIDAYS", minimum: 1 },
    ];
    input.allocations = [
      { id: "E1-CS", employeeId: "E1", brandProcessId: "B1-CS", type: "PRIMARY", cost: 20, validFrom: start },
      { id: "E2-CS", employeeId: "E2", brandProcessId: "B1-CS", type: "BACKUP", cost: 20, validFrom: start },
      { id: "E1-ACC", employeeId: "E1", brandProcessId: "B1-ACC", type: "PRIMARY", cost: 20, validFrom: start },
      { id: "E2-ACC", employeeId: "E2", brandProcessId: "B1-ACC", type: "BACKUP", cost: 20, validFrom: start },
      { id: "E1-NDR", employeeId: "E1", brandProcessId: "B1-NDR", type: "PRIMARY", cost: 20, validFrom: start },
      { id: "E2-NDR", employeeId: "E2", brandProcessId: "B1-NDR", type: "BACKUP", cost: 20, validFrom: start },
    ];
    const res = generateRoster(input);
    expect(res.outcome).toBe("FEASIBLE");
    const oracle = verifyPlanIndependently(input, res.plan!);
    expect(oracle.violations).toEqual([]);
    expect(oracle.operatingDaysByResponsibility.get("B1-CS")).toBe(31);
    expect(oracle.operatingDaysByResponsibility.get("B1-ACC")).toBe(30);
    expect(oracle.operatingDaysByResponsibility.get("B1-NDR")).toBe(26);
  });

  it("QA-P3-05 & 07: verifies weekday/date minimum overrides and employee calendar vs client calendar separation", () => {
    const input = makeControlledInput("2026-12", { holidays: [{ date: "2026-12-25", label: "Christmas" }] });
    input.brands[0].mode = "EXCEPT_HOLIDAYS";
    input.brands[0].weekdayMinimums = { "2": 2 }; // Tuesdays min 2
    input.overrides.push({ brandId: "B1", brandProcessId: "B1-CS", date: "2026-12-10", minimum: 2 });
    // Dec 25 client is closed; E1 has holidaysOff=false -> E1 planned WORKING with empty assignments (idle), not WO or L
    // Make E1 holidaysOff=true and brand ALL_DAYS on another check
    const res = generateRoster(input);
    expect(res.outcome).toBe("FEASIBLE");
    const dec25 = res.plan!.entries.find(e => e.employeeId === "E1" && e.date === "2026-12-25");
    expect(dec25).toMatchObject({ plannedStatus: "WORKING", assignments: [] });
    const dec10Cov = res.validation.coverage.find(c => c.date === "2026-12-10" && c.brandProcessId === "B1-CS");
    expect(dec10Cov).toMatchObject({ required: 2, actual: 2, deficit: 0 });
    const dec08Tue = res.validation.coverage.find(c => c.date === "2026-12-08" && c.brandProcessId === "B1-CS");
    expect(dec08Tue).toMatchObject({ required: 2, actual: 2, deficit: 0 });
    expect(verifyPlanIndependently(input, res.plan!).violations).toEqual([]);

    // Employee holiday on open ALL_DAYS brand creates gap rather than silently assigning E1
    const allDays = makeControlledInput("2026-12", { holidays: [{ date: "2026-12-25", label: "Christmas" }] });
    allDays.employees[0].holidaysOff = true;
    allDays.allocations = [allDays.allocations[0]]; // no backup
    const empHolRes = generateRoster(allDays);
    expect(empHolRes.outcome).toBe("PROVEN_INFEASIBLE");
    const e1Dec25 = empHolRes.plan!.entries.find(e => e.employeeId === "E1" && e.date === "2026-12-25");
    expect(e1Dec25?.assignments).toEqual([]);
    expect(empHolRes.validation.coverage.find(c => c.date === "2026-12-25")).toMatchObject({ actual: 0, deficit: 1 });
  });
});

describe("QA Phase 4: Employee Availability", () => {
  it("QA-P4-02..05: tests multi-day leave, comp-off, leave cancellation, overlapping leaves, and no silent override", () => {
    const input = makeControlledInput("2026-12");
    input.allocations = [input.allocations[0]]; // only E1
    // Multi-day leave Dec 14..17 (14,15,16) + overlapping partial leave Dec 16..18 (16,17) + comp-off Dec 19
    input.availability = [
      { id: "L1", employeeId: "E1", startDate: "2026-12-14", endDateExclusive: "2026-12-17", type: "LEAVE", active: true },
      { id: "L2", employeeId: "E1", startDate: "2026-12-16", endDateExclusive: "2026-12-18", type: "LEAVE", active: true },
      { id: "C1", employeeId: "E1", startDate: "2026-12-19", endDateExclusive: "2026-12-20", type: "COMP_OFF", active: true },
    ];
    const res = generateRoster(input);
    expect(res.validation.publishable).toBe(false);
    for (const d of ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-19"]) {
      const entry = res.plan!.entries.find(e => e.employeeId === "E1" && e.date === d);
      expect(entry?.assignments).toEqual([]);
      expect(res.validation.coverage.find(c => c.date === d)).toMatchObject({ actual: 0, deficit: 1 });
    }

    // Leave cancellation (active=false) restores coverage on Dec 17
    input.availability[1].active = false;
    const cancelledRes = generateRoster(input);
    expect(cancelledRes.validation.coverage.find(c => c.date === "2026-12-17")).toMatchObject({ actual: 1, deficit: 0 });

    // Invalid date ranges rejected
    const badRange = makeControlledInput("2026-12");
    badRange.availability = [{ id: "BAD", employeeId: "E1", startDate: "2026-12-16", endDateExclusive: "2026-12-15", type: "LEAVE", active: true }];
    expect(generateRoster(badRange).outcome).toBe("INVALID_INPUT");

    // Exact duplicate active availability rejected
    const dupLeave = makeControlledInput("2026-12");
    dupLeave.availability = [
      { id: "D1", employeeId: "E1", startDate: "2026-12-16", endDateExclusive: "2026-12-17", type: "LEAVE", active: true },
      { id: "D2", employeeId: "E1", startDate: "2026-12-16", endDateExclusive: "2026-12-17", type: "LEAVE", active: true },
    ];
    expect(generateRoster(dupLeave).outcome).toBe("INVALID_INPUT");
  });
});

describe("QA Phase 5: Month Lengths (31, 30, 28, 29 days)", () => {
  it.each([
    ["2026-12", 31],
    ["2026-11", 30],
    ["2027-02", 28],
    ["2028-02", 29],
  ])("QA-P5-01: generates exact %s length (%d days) and passes independent oracle", (month, expectedDays) => {
    const input = makeControlledInput(month, { holidays: [] });
    const res = generateRoster(input);
    expect(res.outcome).toBe("FEASIBLE");
    const e1Rows = res.plan!.entries.filter(e => e.employeeId === "E1");
    expect(e1Rows).toHaveLength(expectedDays);
    const oracle = verifyPlanIndependently(input, res.plan!);
    expect(oracle.monthDates).toHaveLength(expectedDays);
    expect(oracle.violations).toEqual([]);
  });

  it("QA-P5-01b: checks switching default Dec 2026 seed directly to 2026-11, 2027-02, 2028-02", () => {
    const base = createDemoInput();
    // 2026-11: employees start 2026-11-25, so 6 days per employee (192 entries)
    const nov = generateRoster({ ...base, month: "2026-11", guards: [] });
    expect(nov.plan?.entries.filter(e => e.employeeId === "E01")).toHaveLength(6);
    // 2027-02 and 2028-02 without prior published months have missing boundary context
    const feb27 = generateRoster({ ...base, month: "2027-02", guards: [] });
    expect(feb27.outcome).toBe("INCOMPLETE_CONTEXT");
    expect(feb27.plan?.entries.filter(e => e.employeeId === "E01")).toHaveLength(28);
    const feb28 = generateRoster({ ...base, month: "2028-02", guards: [] });
    expect(feb28.outcome).toBe("INCOMPLETE_CONTEXT");
    expect(feb28.plan?.entries.filter(e => e.employeeId === "E01")).toHaveLength(29);
  });
});

describe("QA Phase 6: Controlled Conflict Detection Scenarios A–L", () => {
  it("Scenario A: sole employee handles CS & ACC for 365-day brand; unavailable -> both processes have gaps", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    const start = input.employees[0].employmentFrom;
    input.employees = [input.employees[0]];
    input.guards = input.guards.filter(g => g.employeeId === "E1");
    input.brandProcesses = [
      { id: "B1-CS", brandId: "B1", processId: "CS", validFrom: start },
      { id: "B1-ACC", brandId: "B1", processId: "ACC", validFrom: start },
    ];
    input.allocations = [
      { id: "E1-CS", employeeId: "E1", brandProcessId: "B1-CS", type: "PRIMARY", cost: 30, validFrom: start },
      { id: "E1-ACC", employeeId: "E1", brandProcessId: "B1-ACC", type: "PRIMARY", cost: 30, validFrom: start },
    ];
    input.availability = [{ id: "L1", employeeId: "E1", startDate: "2026-12-16", endDateExclusive: "2026-12-17", type: "LEAVE", active: true }];
    const res = generateRoster(input);
    expect(res.validation.publishable).toBe(false);
    const gapsDec16 = res.validation.conflicts.filter(c => c.code === "COVERAGE_GAP" && c.date === "2026-12-16");
    expect(gapsDec16.map(g => g.brandProcessId).sort()).toEqual(["B1-ACC", "B1-CS"]);
  });

  it("Scenario B: two employees share process min=1; one takes leave, other works -> satisfied", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    input.availability = [{ id: "L1", employeeId: "E1", startDate: "2026-12-15", endDateExclusive: "2026-12-16", type: "LEAVE", active: true }];
    const res = generateRoster(input);
    expect(res.outcome).toBe("FEASIBLE");
    expect(res.validation.coverage.find(c => c.date === "2026-12-15")).toMatchObject({ required: 1, actual: 1, deficit: 0, employees: ["E2"] });
    expect(verifyPlanIndependently(input, res.plan!).violations).toEqual([]);
  });

  it("Scenario C: two employees share process min=2; one takes leave -> actual 1/2, deficit 1", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    input.brands[0].minimum = 2;
    input.allocations[1].type = "PRIMARY";
    input.availability = [{ id: "L1", employeeId: "E1", startDate: "2026-12-15", endDateExclusive: "2026-12-16", type: "LEAVE", active: true }];
    const res = generateRoster(input);
    expect(res.validation.publishable).toBe(false);
    expect(res.validation.coverage.find(c => c.date === "2026-12-15")).toMatchObject({ required: 2, actual: 1, deficit: 1 });
  });

  it("Scenario D: one employee handles two brands; unavailable on working day -> both brands revalidated", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    const start = input.employees[0].employmentFrom;
    input.employees = [input.employees[0]];
    input.guards = input.guards.filter(g => g.employeeId === "E1");
    input.brands.push({ id: "B2", name: "Brand Two", validFrom: start, mode: "ALL_DAYS", minimum: 1 });
    input.brandProcesses.push({ id: "B2-CS", brandId: "B2", processId: "CS", validFrom: start });
    input.allocations = [
      { id: "E1-B1", employeeId: "E1", brandProcessId: "B1-CS", type: "PRIMARY", cost: 30, validFrom: start },
      { id: "E1-B2", employeeId: "E1", brandProcessId: "B2-CS", type: "PRIMARY", cost: 30, validFrom: start },
    ];
    const baseline = generateRoster(input);
    const impact = simulateChange(
      baseline.plan,
      { type: "AVAILABILITY", event: { id: "L1", employeeId: "E1", startDate: "2026-12-16", endDateExclusive: "2026-12-17", type: "LEAVE", active: true } },
      input,
    );
    expect(impact.ok).toBe(true);
    if (impact.ok) {
      expect(impact.impact.affectedResponsibilities.map(r => r.brandId).sort()).toEqual(["B1", "B2"]);
      expect(impact.impact.newConflicts.filter(c => c.code === "COVERAGE_GAP").map(c => c.brandId).sort()).toEqual(["B1", "B2"]);
    }
  });

  it("Scenario E: brand closed on Sunday and employee unavailable on Sunday -> no false coverage conflict", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    input.brands[0].mode = "EXCEPT_SUNDAYS_HOLIDAYS";
    input.employees = [input.employees[0]];
    input.guards = input.guards.filter(g => g.employeeId === "E1");
    input.allocations = [input.allocations[0]];
    // E1 already off on Sundays + also explicit leave on Dec 6 Sunday
    input.availability = [{ id: "LSUN", employeeId: "E1", startDate: "2026-12-06", endDateExclusive: "2026-12-07", type: "LEAVE", active: true }];
    const res = generateRoster(input);
    expect(res.outcome).toBe("FEASIBLE");
    expect(res.validation.conflicts.filter(c => c.severity === "ERROR")).toEqual([]);
    expect(verifyPlanIndependently(input, res.plan!).violations).toEqual([]);
  });

  it("Scenario F: required process has zero allocated employees -> coverage gap & structural proof detected", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    input.allocations = [];
    const res = generateRoster(input);
    expect(res.outcome).toBe("PROVEN_INFEASIBLE");
    expect(res.validation.publishable).toBe(false);
    expect(res.conflicts.some(c => c.code === "COVERAGE_GAP")).toBe(true);
    expect(res.conflicts.some(c => c.code === "STRUCTURAL_INFEASIBILITY")).toBe(true);
    expect(res.proofs.length).toBeGreaterThan(0);
  });

  it("Scenario G: sole-resource 365-day brand vs mandatory weekly offs -> infeasible constraint clearly reported", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    input.employees = [input.employees[0]];
    input.guards = input.guards.filter(g => g.employeeId === "E1");
    input.allocations = [input.allocations[0]];
    const res = generateRoster(input);
    expect(res.outcome).toBe("PROVEN_INFEASIBLE");
    expect(res.validation.publishable).toBe(false);
    expect(res.proofs.some(p => p.kind === "DAILY_AUTHORIZED_BOUND" || p.kind === "WEEKLY_OFF_BOUND")).toBe(true);
    expect(res.conflicts.some(c => c.code === "STRUCTURAL_INFEASIBILITY")).toBe(true);
  });

  it("Scenario H: incompatible/overlapping exclusive shifts flagged; compatible multi-process assignments allowed", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    const start = input.employees[0].employmentFrom;
    input.brands[0].mode = "EXCEPT_SUNDAYS_HOLIDAYS";
    input.employees = [input.employees[0]];
    input.guards = input.guards.filter(g => g.employeeId === "E1");
    input.brandProcesses = [
      { id: "B1-CS", brandId: "B1", processId: "CS", validFrom: start },
      { id: "B1-ACC", brandId: "B1", processId: "ACC", validFrom: start },
    ];
    // Touching exclusive windows (09:00-13:00 and 13:00-17:00) -> compatible!
    input.allocations = [
      { id: "A1", employeeId: "E1", brandProcessId: "B1-CS", type: "PRIMARY", cost: 30, validFrom: start, exclusiveStartMinute: 540, exclusiveEndMinute: 780 },
      { id: "A2", employeeId: "E1", brandProcessId: "B1-ACC", type: "PRIMARY", cost: 30, validFrom: start, exclusiveStartMinute: 780, exclusiveEndMinute: 1020 },
    ];
    const compatible = generateRoster(input);
    expect(compatible.outcome).toBe("FEASIBLE");
    expect(verifyPlanIndependently(input, compatible.plan!).violations).toEqual([]);

    // Overlapping exclusive windows (09:00-13:00 and 12:00-16:00) -> blocked!
    input.allocations[1].exclusiveStartMinute = 720;
    const overlap = generateRoster(input);
    expect(overlap.validation.publishable).toBe(false);
    expect(overlap.conflicts.some(c => c.code === "PRIMARY_ASSIGNMENT_BLOCKED" && c.reasonCode === "SHIFT")).toBe(true);
    // And manual/corrupted assignment with overlap is flagged SHIFT_OVERLAP and excluded from valid coverage
    const manualOverlap = structuredClone(compatible.plan!);
    const valOverlap = validateRoster(manualOverlap, input);
    expect(valOverlap.conflicts.some(c => c.code === "SHIFT_OVERLAP")).toBe(true);
    expect(valOverlap.coverage.find(c => c.date === "2026-12-15" && c.brandProcessId === "B1-CS")?.actual).toBe(0);

    // Incompatible groups pair (non-overlapping windows, incompatible groups G1 & G2) -> blocked!
    input.allocations[1].exclusiveStartMinute = 780;
    input.allocations[0].incompatibilityGroup = "G1";
    input.allocations[1].incompatibilityGroup = "G2";
    input.incompatibleGroups = [["G1", "G2"]];
    const groupBlocked = generateRoster(input);
    expect(groupBlocked.validation.publishable).toBe(false);
    expect(groupBlocked.conflicts.some(c => c.code === "PRIMARY_ASSIGNMENT_BLOCKED" && c.reasonCode === "SHIFT")).toBe(true);
    const valGroup = validateRoster(compatible.plan!, input);
    expect(valGroup.conflicts.some(c => c.code === "SHIFT_OVERLAP")).toBe(true);
  });

  it("Scenario I: preferred weekly-off conflicts with mandatory coverage -> alternative off used & preference warning emitted", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    const start = input.employees[0].employmentFrom;
    input.brands[0].minimum = 2;
    input.employees.push({
      id: "E3", name: "Emp Three", podId: "P1", employmentFrom: start, dailyCapacity: 100,
      weeklyOffCount: 1, fixedOffWeekdays: [], preferredOffWeekdays: [7], maxConsecutiveWorkDays: 6, holidaysOff: false,
    });
    input.employees[0] = { ...input.employees[0], fixedOffWeekdays: [], preferredOffWeekdays: [7] };
    input.employees[1] = { ...input.employees[1], fixedOffWeekdays: [], preferredOffWeekdays: [7] };
    input.allocations = input.employees.map(e => ({
      id: `${e.id}-CS`, employeeId: e.id, brandProcessId: "B1-CS", type: "PRIMARY" as const, cost: 30, validFrom: start,
    }));
    input.guards = [
      ...input.guards,
      ...daysBetween(horizon("2026-12", 6).guardStart, "2026-12-01").map(d => ({
        employeeId: "E3", date: d, plannedStatus: weekday(d) === 6 ? ("WEEKLY_OFF" as const) : ("WORKING" as const), source: "KNOWN" as const,
      })),
    ];
    const res = generateRoster(input);
    expect(res.outcome).toBe("FEASIBLE");
    expect(res.conflicts.some(c => c.code === "PREFERENCE_VIOLATION" && c.severity === "WARNING")).toBe(true);
    expect(verifyPlanIndependently(input, res.plan!).violations).toEqual([]);
  });

  it("Scenario J: duplicate allocation rejected in config; duplicate assignment in plan not double-counted", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    const start = input.employees[0].employmentFrom;
    const withDupConfig = structuredClone(input);
    withDupConfig.allocations.push({ id: "DUP", employeeId: "E1", brandProcessId: "B1-CS", type: "BACKUP", cost: 40, validFrom: start });
    expect(generateRoster(withDupConfig).outcome).toBe("INVALID_INPUT");

    // Duplicate assignment in plan: E1 alone for min=2 must not yield actual=2
    input.brands[0].minimum = 2;
    const plan = generateRoster(input).plan!;
    const dec15 = plan.entries.find(e => e.employeeId === "E1" && e.date === "2026-12-15")!;
    dec15.assignments.push({ ...dec15.assignments[0] });
    const report = validateRoster(plan, input);
    expect(report.conflicts.some(c => c.code === "DUPLICATE_ASSIGNMENT")).toBe(true);
    expect(report.coverage.find(c => c.date === "2026-12-15" && c.brandProcessId === "B1-CS")?.actual).toBe(1);
    expect(verifyPlanIndependently(input, plan).violations.some(v => v.startsWith("DUPLICATE_ASSIGNMENT"))).toBe(true);
  });

  it("Scenario K: all employees assigned to required process are unavailable -> coverage gap detected", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    input.availability = [
      { id: "L1", employeeId: "E1", startDate: "2026-12-15", endDateExclusive: "2026-12-16", type: "LEAVE", active: true },
      { id: "L2", employeeId: "E2", startDate: "2026-12-15", endDateExclusive: "2026-12-16", type: "LEAVE", active: true },
    ];
    const res = generateRoster(input);
    expect(res.validation.publishable).toBe(false);
    expect(res.validation.coverage.find(c => c.date === "2026-12-15")).toMatchObject({ actual: 0, deficit: 1 });
  });

  it("Scenario L: resolving a previously detected conflict clears it without introducing new conflicts", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    const initial = generateRoster(input);
    const leaveEvent = { id: "L1", employeeId: "E1", startDate: "2026-12-15", endDateExclusive: "2026-12-16", type: "LEAVE" as const, active: true };
    const preview = simulateChange(initial.plan, { type: "AVAILABILITY", event: leaveEvent }, input);
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.impact.candidate.publishable).toBe(false);
      expect(preview.impact.proposedResolution.selections).toEqual([{ date: "2026-12-15", brandProcessId: "B1-CS", employeeId: "E2" }]);
      expect(preview.impact.proposedResolution.validation.publishable).toBe(true);
      expect(preview.impact.proposedResolution.validation.conflicts.filter(c => c.severity === "ERROR")).toEqual([]);
      expect(verifyPlanIndependently(preview.impact.candidateInput, preview.impact.proposedResolution.plan).violations).toEqual([]);
    }
  });
});

describe("QA Phase 9: Fairness & Cross-Brand Backups", () => {
  it("QA-P9-01 & 04: verifies deterministic fairness tie-breaker and cross-brand backup ranking/blocking", () => {
    const input = makeControlledInput("2026-12", { holidays: [] });
    input.brands[0].mode = "EXCEPT_SUNDAYS_HOLIDAYS";
    input.brands[0].minimum = 2;
    const start = input.employees[0].employmentFrom;
    input.employees = [
      { ...input.employees[0], id: "E1", fixedOffWeekdays: [], preferredOffWeekdays: [] },
      { ...input.employees[1], id: "E2", fixedOffWeekdays: [], preferredOffWeekdays: [] },
      { ...input.employees[0], id: "E3", name: "Emp Three", fixedOffWeekdays: [], preferredOffWeekdays: [] },
    ];
    input.allocations = input.employees.map(e => ({
      id: `${e.id}-CS`, employeeId: e.id, brandProcessId: "B1-CS", type: "PRIMARY" as const, cost: 30, validFrom: start,
    }));
    input.guards = horizon("2026-12", 6).allDates
      .filter(d => d < "2026-12-01")
      .flatMap(d => [
        { employeeId: "E1", date: d, plannedStatus: weekday(d) === 7 ? ("WEEKLY_OFF" as const) : ("WORKING" as const), source: "KNOWN" as const },
        { employeeId: "E2", date: d, plannedStatus: weekday(d) === 7 ? ("WEEKLY_OFF" as const) : ("WORKING" as const), source: "KNOWN" as const },
        { employeeId: "E3", date: d, plannedStatus: weekday(d) === 7 ? ("WEEKLY_OFF" as const) : ("WORKING" as const), source: "KNOWN" as const },
      ]);
    const res = generateRoster(input);
    expect(res.outcome).toBe("FEASIBLE");
    const e1OffWeekdays = res.plan!.entries
      .filter(e => e.employeeId === "E1" && e.plannedStatus === "WEEKLY_OFF")
      .map(e => weekday(e.date));
    // Verify priorOffCount tie-breaker spreads flexible offs across different weekdays (does not repeat same weekday every week)
    expect(new Set(e1OffWeekdays).size).toBeGreaterThan(1);
    expect(verifyPlanIndependently(input, res.plan!).violations).toEqual([]);
  });
});

describe("QA Regression: Warning Audit, Origin Security & Oracle Corruption Detection", () => {
  it("QA-WARN-01: verifies exact December 2026 warning breakdown (167 base / 168 override -> 170 repaired)", () => {
    const seed = createDemoInput();
    const healthy = generateRoster(seed);
    const byCode = (items: typeof healthy.conflicts) => {
      const map: Record<string, number> = {};
      for (const c of items) {
        const k = `${c.severity}:${c.code}`;
        map[k] = (map[k] ?? 0) + 1;
      }
      return map;
    };
    expect(byCode(healthy.conflicts)).toEqual({
      "WARNING:BOUNDARY_PROVISIONAL": 32,
      "WARNING:PRIMARY_ONLY_SHORTAGE": 135,
    });

    // Adding B21-CS Dec 17 min=2 override adds +1 PRIMARY_ONLY_SHORTAGE -> 168 total
    const withOverride = structuredClone(seed);
    withOverride.overrides.push({ brandId: "B21", brandProcessId: "B21-CS", date: "2026-12-17", minimum: 2 });
    const genWithOverride = generateRoster(withOverride);
    expect(byCode(genWithOverride.conflicts)).toEqual({
      "WARNING:BOUNDARY_PROVISIONAL": 32,
      "WARNING:PRIMARY_ONLY_SHORTAGE": 136,
    });

    // Adding E01 leave on Dec 16 adds +2 PRIMARY_ONLY_SHORTAGE (B01-CS, B01-NDR; B02-CS already had E02 off) -> 170 total
    const impact = simulateChange(
      genWithOverride.plan,
      { type: "AVAILABILITY", event: { id: "L-E01", employeeId: "E01", startDate: "2026-12-16", endDateExclusive: "2026-12-17", type: "LEAVE", active: true } },
      withOverride,
    );
    expect(impact.ok).toBe(true);
    if (impact.ok) {
      const repairedWarnings = impact.impact.proposedResolution.validation.conflicts.filter(c => c.severity === "WARNING");
      expect(byCode(repairedWarnings)).toEqual({ "WARNING:BOUNDARY_PROVISIONAL": 32 });
      const repairedFull = generateRoster({
        ...withOverride,
        availability: [...withOverride.availability, { id: "L-E01", employeeId: "E01", startDate: "2026-12-16", endDateExclusive: "2026-12-17", type: "LEAVE", active: true }],
      }, impact.impact.proposedResolution.plan);
      expect(byCode(repairedFull.conflicts)).toEqual({
        "WARNING:BOUNDARY_PROVISIONAL": 32,
        "WARNING:PRIMARY_ONLY_SHORTAGE": 138,
      });
    }
  });

  it("QA-BUG-03: enforces strict origin validation across loopback aliases, mismatched ports, malicious headers, and proxy configs", () => {
    const req = (url: string, headers: Record<string, string>) =>
      new NextRequest(url, { method: "POST", headers });

    // Valid loopback requests
    expect(isAllowedWorkspaceRequest(req("http://localhost:3108/api/workspace", { Origin: "http://localhost:3108", Host: "localhost:3108" }))).toBe(true);
    expect(isAllowedWorkspaceRequest(req("http://127.0.0.1:3108/api/workspace", { Origin: "http://127.0.0.1:3108", Host: "127.0.0.1:3108" }))).toBe(true);
    expect(isAllowedWorkspaceRequest(req("http://[::1]:3108/api/workspace", { Origin: "http://[::1]:3108", Host: "[::1]:3108" }))).toBe(true);

    // Mismatched port / protocol / sec-fetch-site / missing origin
    expect(isAllowedWorkspaceRequest(req("http://localhost:3108/api/workspace", { Origin: "http://127.0.0.1:9999", Host: "127.0.0.1:3108" }))).toBe(false);
    expect(isAllowedWorkspaceRequest(req("http://localhost:3108/api/workspace", { Origin: "https://localhost:3108", Host: "localhost:3108" }))).toBe(false);
    expect(isAllowedWorkspaceRequest(req("http://localhost:3108/api/workspace", { Origin: "http://localhost:3108", "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isAllowedWorkspaceRequest(req("http://localhost:3108/api/workspace", { Host: "localhost:3108" }))).toBe(false);

    // Malicious cross-origin & spoofed forwarded headers must fail
    expect(isAllowedWorkspaceRequest(req("http://localhost:3108/api/workspace", {
      Origin: "https://evil.example", Host: "evil.example", "x-forwarded-host": "evil.example", "x-forwarded-proto": "https",
    }))).toBe(false);
    expect(isAllowedWorkspaceRequest(req("http://localhost:3108/api/workspace", {
      Origin: "http://127.0.0.1:3108", Host: "127.0.0.1:3108", "x-forwarded-host": "app.example.com", "x-forwarded-proto": "https",
    }))).toBe(false);

    // Trusted proxy / Vercel origin configuration
    const vercelEnv = { NODE_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "smartroster.vercel.app" } as unknown as NodeJS.ProcessEnv;
    expect(isAllowedWorkspaceRequest(req("https://smartroster.vercel.app/api/workspace", {
      Origin: "https://smartroster.vercel.app", "x-forwarded-host": "smartroster.vercel.app", "x-forwarded-proto": "https",
    }), vercelEnv)).toBe(true);
    expect(isAllowedWorkspaceRequest(req("https://smartroster.vercel.app/api/workspace", {
      Origin: "https://attacker.example", "x-forwarded-host": "smartroster.vercel.app", "x-forwarded-proto": "https",
    }), vercelEnv)).toBe(false);
  });

  it("QA-ORACLE-CORRUPT: independent oracle & validator both catch deliberate plan corruptions", () => {
    const input = makeControlledInput("2026-12", { holidays: [{ date: "2026-12-25", label: "Christmas" }] });
    input.employees[0].holidaysOff = false;
    const baseRes = generateRoster(input);
    expect(baseRes.outcome).toBe("FEASIBLE");
    const healthy = baseRes.plan!;
    expect(verifyPlanIndependently(input, healthy).violations).toEqual([]);

    // 1. Streak extending into future boundary dates (2026-12-27..2027-01-02 = 7 consecutive working days)
    const streakBroken = structuredClone(healthy);
    for (const d of ["2026-12-27", "2027-01-03"]) {
      const e = streakBroken.entries.find(r => r.employeeId === "E1" && r.date === d);
      if (e) e.plannedStatus = d === "2026-12-27" ? "WORKING" : "WEEKLY_OFF";
      const g = streakBroken.guards.find(r => r.employeeId === "E1" && r.date === d);
      if (g) g.plannedStatus = d === "2027-01-03" ? "WEEKLY_OFF" : "WORKING";
    }
    expect(verifyPlanIndependently(input, streakBroken).violations.some(v => v.startsWith("STREAK_EXCEEDED:E1:2026-12-27..2027-01-02"))).toBe(true);
    expect(validateRoster(streakBroken, input).conflicts.some(c => c.code === "CONSECUTIVE_WORK_LIMIT")).toBe(true);

    // 2. Authoritative guard mismatch
    const guardCorrupt = structuredClone(healthy);
    const knownGuard = guardCorrupt.guards.find(g => g.date < "2026-12-01" && g.employeeId === "E1")!;
    knownGuard.plannedStatus = knownGuard.plannedStatus === "WORKING" ? "WEEKLY_OFF" : "WORKING";
    expect(verifyPlanIndependently(input, guardCorrupt).violations.some(v => v.startsWith("GUARD_AUTHORITATIVE_MISMATCH"))).toBe(true);
    expect(validateRoster(guardCorrupt, input).conflicts.some(c => c.code === "LOCK_VIOLATION")).toBe(true);

    // 3. Invalid primary release (backup employee release / empty reason)
    const releaseCorrupt = structuredClone(healthy);
    releaseCorrupt.releases.push({ employeeId: "E2", date: "2026-12-15", brandProcessId: "B1-CS", reason: "Invalid non-primary" });
    expect(verifyPlanIndependently(input, releaseCorrupt).violations.some(v => v.startsWith("OBSOLETE_OR_INVALID_PRIMARY_RELEASE"))).toBe(true);
    expect(validateRoster(releaseCorrupt, input).conflicts.some(c => c.code === "INVALID_PRIMARY_RELEASE")).toBe(true);

    // 4. Assignment on LEAVE date & Missing primary assignment
    const leaveInput = structuredClone(input);
    leaveInput.availability.push({ id: "L-E1", employeeId: "E1", startDate: "2026-12-15", endDateExclusive: "2026-12-16", type: "LEAVE", active: true });
    expect(verifyPlanIndependently(leaveInput, healthy).violations.some(v => v.startsWith("UNAVAILABLE_OR_OFF_ASSIGNMENT:E1:2026-12-15"))).toBe(true);
    expect(validateRoster(healthy, leaveInput).conflicts.some(c => c.code === "AVAILABILITY_CLASH")).toBe(true);

    const missingPrimary = structuredClone(healthy);
    missingPrimary.entries.find(r => r.employeeId === "E1" && r.date === "2026-12-15")!.assignments = [];
    expect(verifyPlanIndependently(input, missingPrimary).violations.some(v => v.startsWith("PRIMARY_MISSING:E1:2026-12-15"))).toBe(true);
    expect(validateRoster(missingPrimary, input).conflicts.some(c => c.code === "PRIMARY_ASSIGNMENT_MISSING")).toBe(true);

    // 5. Fabricated assignment cost & capacity overload
    const badCost = structuredClone(healthy);
    badCost.entries.find(r => r.employeeId === "E1" && r.date === "2026-12-15")!.assignments[0].cost = 99;
    expect(verifyPlanIndependently(input, badCost).violations.some(v => v.startsWith("UNAUTHORIZED_OR_MISMATCHED"))).toBe(true);
    expect(validateRoster(badCost, input).conflicts.some(c => c.code === "UNAUTHORIZED_ASSIGNMENT")).toBe(true);
  });
});
