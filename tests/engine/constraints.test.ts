import { describe, expect, it } from "vitest";
import { generateRoster, recommendBackups, simulateChange, validateRoster } from "../../src/engine";
import type { Allocation, Conflict, PlanningInput, RosterPlan } from "../../src/engine";
import { addDays } from "../../src/engine/dates";
import { allocation, employee, leave, next, openDuring, sunday, target, tiny, week } from "../fixtures/tiny";

const codes = (report: { conflicts: Conflict[] }) => report.conflicts.map(item => item.code);
function assignment(item: Allocation) {
  return { allocationId: item.id, source: item.type, cost: item.cost, brandProcessId: item.brandProcessId };
}
function row(plan: RosterPlan, person: string, date = target) {
  return plan.entries.find(item => item.employeeId === person && item.date === date)!;
}
function workingPlan(input: PlanningInput): RosterPlan {
  const result = generateRoster(input);
  expect(result.outcome).toBe("FEASIBLE");
  return result.plan!;
}

describe("independent safety and coverage validation", () => {
  it("T06 excludes duplicated staff, preserves extra primary work and keeps process shortages separate", () => {
    const input = tiny(["A", "B", "C"], ["X", "Y"]);
    input.brands[0].minimum = 2;
    input.allocations = [allocation("A", "X", 40), allocation("B", "X", 40),
      ...input.employees.map(person => allocation(person.id, "Y", 40))];
    const plan = workingPlan(input);
    expect(row(plan, "A").assignments.map(item => item.brandProcessId)).toEqual(["X", "Y"]);
    expect(row(plan, "C").assignments).toHaveLength(1);
    row(plan, "A").assignments.push(assignment(input.allocations[0]));
    const report = validateRoster(plan, input);
    expect(codes(report)).toContain("DUPLICATE_ASSIGNMENT");
    expect(report.coverage).toMatchObject([
      { brandProcessId: "X", actual: 1, deficit: 1, employees: ["B"] },
      { brandProcessId: "Y", actual: 3, deficit: 0 },
    ]);
    expect(report.metrics).toMatchObject({ requiredHeadcount: 3, fulfilledHeadcount: 2, requiredProcessDays: 2, fullyCoveredProcessDays: 1 });
    row(plan, "C").assignments = [];
    expect(codes(validateRoster(plan, input))).toContain("PRIMARY_ASSIGNMENT_MISSING");
  });

  it("T07 counts valid cross-brand work, excludes overloaded days and rejects fabricated costs", () => {
    const input = tiny(["A"], ["X", "Y"]);
    input.allocations = [allocation("A", "X", 40), allocation("A", "Y", 50)];
    const healthy = workingPlan(input);
    expect(row(healthy, "A").assignments.reduce((sum, item) => sum + item.cost, 0)).toBe(90);

    input.allocations[0].cost = 60;
    const generated = generateRoster(input);
    expect(generated.outcome).toBe("UNRESOLVED");
    expect(generated.proofs).toEqual([]);
    expect(generated.conflicts).toContainEqual(expect.objectContaining({ code: "PRIMARY_ASSIGNMENT_BLOCKED", reasonCode: "CAPACITY" }));
    row(healthy, "A").assignments[0].cost = 60;
    const report = validateRoster(healthy, input);
    expect(report.conflicts).toContainEqual(expect.objectContaining({ code: "CAPACITY_OVERLOAD", actual: 110, required: 100 }));
    expect(report.coverage.map(item => item.actual)).toEqual([0, 0]);
    row(healthy, "A").assignments[0].cost = 1;
    const forged = validateRoster(healthy, input);
    expect(codes(forged)).toEqual(expect.arrayContaining(["CAPACITY_OVERLOAD", "UNAUTHORIZED_ASSIGNMENT"]));
    expect(forged.coverage.map(item => item.actual)).toEqual([0, 0]);
    input.allocations[0].cost = 0;
    expect(generateRoster(input).outcome).toBe("INVALID_INPUT");
  });

  it("T15 detects exclusive windows and incompatible groups, allows touching endpoints, and rejects overnight input", () => {
    const input = tiny(["A"], ["X", "Y"]);
    input.allocations = [
      allocation("A", "X", 30, "PRIMARY", { exclusiveStartMinute: 9 * 60, exclusiveEndMinute: 13 * 60, incompatibilityGroup: "x" }),
      allocation("A", "Y", 30, "PRIMARY", { exclusiveStartMinute: 13 * 60, exclusiveEndMinute: 15 * 60, incompatibilityGroup: "y" }),
    ];
    const plan = workingPlan(input);
    expect(row(plan, "A").assignments).toHaveLength(2);
    input.allocations[1].exclusiveStartMinute = 11 * 60;
    expect(codes(validateRoster(plan, input))).toContain("SHIFT_OVERLAP");
    expect(validateRoster(plan, input).coverage.map(item => item.actual)).toEqual([0, 0]);
    expect(generateRoster(input).conflicts).toContainEqual(expect.objectContaining({ code: "PRIMARY_ASSIGNMENT_BLOCKED", reasonCode: "SHIFT" }));
    input.allocations[1].exclusiveStartMinute = 13 * 60;
    input.incompatibleGroups = [["y", "x"]];
    expect(codes(validateRoster(plan, input))).toContain("SHIFT_OVERLAP");
    input.allocations[1].exclusiveStartMinute = 22 * 60;
    expect(generateRoster(input).conflicts).toContainEqual(expect.objectContaining({ reasonCode: "exclusiveWindow" }));
  });

  it("T16 refuses same-pod or expired authorizations in preview and validation", () => {
    const input = tiny(["A", "B", "C", "D"]);
    input.allocations = [allocation("A", "X", 40), allocation("B", "X", 40, "BACKUP", { validTo: target }),
      allocation("D", "X", 40, "BACKUP")];
    const plan = workingPlan(input);
    input.availability.push(leave("A", target));
    row(plan, "A").assignments = [];
    const candidates = recommendBackups({ date: target, brandProcessId: "X" }, plan, input);
    expect(candidates.candidates.map(item => item.employeeId)).toEqual(["D"]);
    for (const employeeId of ["B", "C"]) {
      const rejected = simulateChange(plan, { type: "ASSIGN_BACKUP", selection: { employeeId, brandProcessId: "X", date: target } }, input);
      expect(rejected).toMatchObject({ ok: false, errors: [{ code: "UNAUTHORIZED_ASSIGNMENT" }] });
    }
    row(plan, "B").assignments.push(assignment(input.allocations[1]));
    expect(codes(validateRoster(plan, input))).toContain("UNAUTHORIZED_ASSIGNMENT");
  });

  it("T27 rejects malformed data and detects missing, duplicate and orphaned rows", () => {
    const input = tiny();
    input.allocations.push(allocation("A", "X", 40));
    const plan = workingPlan(input);
    expect(validateRoster({ ...plan, entries: [] }, input).conflicts).toContainEqual(expect.objectContaining({ code: "MISSING_ROSTER_ENTRY" }));
    const duplicate = { ...plan, entries: [...plan.entries, { ...row(plan, "A") }, { ...row(plan, "A"), employeeId: "orphan" }] };
    expect(codes(validateRoster(duplicate, input))).toEqual(expect.arrayContaining(["DUPLICATE_ROSTER_ENTRY", "ORPHAN_REFERENCE", "COVERAGE_GAP"]));
    expect(generateRoster({ ...input, month: "2026-13" }).outcome).toBe("INVALID_INPUT");
    expect(generateRoster({ ...input, allocations: [allocation("forged", "X", 40)] }).outcome).toBe("INVALID_INPUT");
    expect(generateRoster({ ...input, allocations: [...input.allocations, { ...input.allocations[0], id: "duplicate range" }] }).outcome).toBe("INVALID_INPUT");
    expect(generateRoster({ ...input, budget: { maxStates: 5001 } }).outcome).toBe("INVALID_INPUT");
    expect(generateRoster({ ...input, availability: [{ ...leave("A", target), endDateExclusive: target }] }).outcome).toBe("INVALID_INPUT");
  });
});

describe("draft editing and history", () => {
  it("T20 safely swaps a flexible off, validates releases and leaves real gaps visible", () => {
    const input = tiny();
    input.employees[0] = employee("A", { employmentFrom: week, employmentTo: addDays(sunday, 1), weeklyOffCount: 1 });
    input.allocations.push(allocation("A", "X", 40));
    const plan = workingPlan(input);
    const off = plan.entries.find(item => item.plannedStatus === "WEEKLY_OFF")!;
    const swap = simulateChange(plan, { type: "OFF_SWAP", employeeId: "A", from: off.date, to: target }, input);
    expect(swap.ok).toBe(true);
    if (swap.ok) {
      expect(row(swap.impact.candidatePlan, "A").plannedStatus).toBe("WEEKLY_OFF");
      expect(row(swap.impact.candidatePlan, "A", off.date).locked).toBe(true);
      expect(generateRoster(swap.impact.candidateInput, swap.impact.candidatePlan).plan?.entries.find(item => item.date === target)?.plannedStatus).toBe("WEEKLY_OFF");
      expect(swap.impact.candidate.metrics.missingHeadcount).toBe(1);
    }
    const refused = simulateChange(plan, { type: "REMOVE_ASSIGNMENT", employeeId: "A", date: target, brandProcessId: "X" }, input);
    expect(refused).toMatchObject({ ok: false, errors: [{ code: "INVALID_PRIMARY_RELEASE" }] });
    const release = simulateChange(plan, { type: "REMOVE_ASSIGNMENT", employeeId: "A", date: target, brandProcessId: "X", reason: "Approved transfer" }, input);
    expect(release.ok).toBe(true);
    if (release.ok) {
      expect(release.impact.candidatePlan.releases).toHaveLength(1);
      expect(release.impact.candidate.publishable).toBe(false);
      expect(codes(release.impact.candidate)).toEqual(["COVERAGE_GAP"]);
    }
    input.employees[0].fixedOffWeekdays = [1];
    const fixed = workingPlan(input);
    expect(simulateChange(fixed, { type: "OFF_SWAP", employeeId: "A", from: week, to: target }, input))
      .toMatchObject({ ok: false, errors: [{ code: "WEEKLY_OFF_VIOLATION" }] });
  });

  it("T23 preserves frozen past duties and future manual assignment locks", () => {
    const input = tiny(["A"], ["X", "Y"]);
    openDuring(input, target, addDays(next, 1));
    input.employees[0].employmentTo = addDays(next, 1);
    input.allocations = [allocation("A", "X", 40), allocation("A", "Y", 50)];
    const baseline = workingPlan(input);
    row(baseline, "A", next).assignments[1].locked = true;
    const frozen = structuredClone(input);
    const nextInput: PlanningInput = { ...input, asOfDate: next, historical: frozen,
      allocations: [{ ...input.allocations[0], cost: 30 }, input.allocations[1]] };
    const revised = generateRoster(nextInput, baseline);
    expect(revised.outcome).toBe("FEASIBLE");
    expect(row(revised.plan!, "A", target)).toEqual(row(baseline, "A", target));
    expect(row(revised.plan!, "A", next).assignments.map(item => [item.cost, item.locked])).toEqual([[30, undefined], [50, true]]);

    const denied = generateRoster({ ...nextInput, historical: undefined }, baseline);
    expect(denied.outcome).toBe("INCOMPLETE_CONTEXT");
    const leavePlan = { ...nextInput, baseline };
    const preview = simulateChange(revised.plan, { type: "AVAILABILITY", event: leave("A", next) }, leavePlan);
    expect(preview).toMatchObject({ ok: true, impact: { requiresLockAcknowledgement: true, candidate: { publishable: false } } });
    const superseded = simulateChange(revised.plan, { type: "AVAILABILITY", event: leave("A", next), acknowledgeLocks: true }, leavePlan);
    expect(superseded.ok).toBe(true);
    if (superseded.ok) {
      expect(row(superseded.impact.candidatePlan, "A", next).assignments).toEqual([]);
      expect(row(superseded.impact.candidatePlan, "A", target)).toEqual(row(baseline, "A", target));
      expect(codes(superseded.impact.candidate)).not.toContain("LOCK_VIOLATION");
    }
  });
});
