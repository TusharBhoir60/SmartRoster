import { expect, it } from "vitest";
import { generateRoster, simulateChange, validateRoster } from "../../src/engine";
import { createDemoInput } from "../../src/demo/seed";
import { allocation, target, tiny } from "../fixtures/tiny";

function releasedPlan() {
  const input = tiny(["A", "B", "C"]);
  input.employees[0].employmentFrom = "2026-12-15";
  input.allocations = ["A", "B", "C"].map(id => allocation(id, "X", 20));
  const draft = generateRoster(input).plan!;
  const a = simulateChange(draft, { type: "REMOVE_ASSIGNMENT", employeeId: "A", date: target,
    brandProcessId: "X", reason: "Transfer A for the day" }, input);
  if (!a.ok) throw Error("Expected A release");
  const c = simulateChange(a.impact.candidatePlan, { type: "REMOVE_ASSIGNMENT", employeeId: "C", date: target,
    brandProcessId: "X", reason: "Transfer C for the day" }, input);
  if (!c.ok || !c.impact.candidate.publishable) throw Error("Expected covered plan with two releases");
  return { input, plan: c.impact.candidatePlan };
}

it.each(["end allocation", "change role", "end employment"] as const)(
  "EA-02 retires only the obsolete future release when rules %s", mode => {
    const { input, plan } = releasedPlan();
    const before = structuredClone(plan);
    if (mode === "end allocation") input.allocations[0].validTo = target;
    if (mode === "change role") input.allocations[0].type = "BACKUP";
    if (mode === "end employment") {
      input.employees[0].employmentFrom = "2026-12-15";
      input.employees[0].employmentTo = target;
    }
    expect(validateRoster(plan, input).conflicts).toContainEqual(expect.objectContaining({ code: "INVALID_PRIMARY_RELEASE", employeeId: "A" }));
    const revised = generateRoster(input, plan);
    expect(revised.outcome).toBe("FEASIBLE");
    expect(revised.plan?.releases).toEqual([expect.objectContaining({ employeeId: "C", reason: "Transfer C for the day" })]);
    expect(revised.plan?.entries.find(row => row.employeeId === "C")?.assignments).toEqual([]);
    expect(plan).toEqual(before);
  },
);

it("EA-02 preserves frozen past releases when live authorizations change", () => {
  const { input, plan } = releasedPlan();
  const historical = structuredClone(input);
  input.asOfDate = "2026-12-17";
  input.allocations[0].validTo = target;
  const revised = generateRoster({ ...input, historical }, plan);
  expect(revised.validation.publishable).toBe(true);
  expect(revised.plan).toEqual(plan);
});

it("EA-04 distinguishes empty operational scope, idle employment, and missing masters", () => {
  const empty = generateRoster({ ...createDemoInput(), month: "2026-10", guards: [] });
  expect(empty.plan?.entries).toEqual([]);
  expect(empty.validation.publishable).toBe(false);
  expect(empty.validation.conflicts).toContainEqual(expect.objectContaining({ code: "EMPTY_ROSTER_SCOPE", severity: "ERROR" }));
  expect(empty.validation.metrics.headcountFulfillment).toBeNull();

  const idle = tiny();
  idle.brands[0].minimum = 0;
  expect(generateRoster(idle)).toMatchObject({ outcome: "FEASIBLE", validation: { publishable: true, metrics: { headcountFulfillment: null } } });
  expect(generateRoster({ ...idle, employees: [] }).outcome).toBe("INVALID_INPUT");
});

it("EA-02 reconciles a future release in a change preview without dropping other releases", () => {
  const { input, plan } = releasedPlan();
  const ended = { ...input.allocations[0], validTo: target };
  const impact = simulateChange(plan, { type: "ALLOCATION", allocation: ended }, input);
  if (!impact.ok) throw Error("Expected a valid allocation change");
  expect(impact.impact.candidate.publishable).toBe(true);
  expect(impact.impact.candidatePlan.releases.map(item => item.employeeId)).toEqual(["C"]);
  expect(plan.releases.map(item => item.employeeId)).toEqual(["A", "C"]);

  const later = simulateChange(plan, { type: "HOLIDAY", holiday: { date: "2026-12-24", label: "Holiday" } },
    { ...input, allocations: [ended, ...input.allocations.slice(1)] });
  if (!later.ok) throw Error("Expected a valid later change");
  expect(later.impact.resolvedConflicts).toContainEqual(expect.objectContaining({ code: "INVALID_PRIMARY_RELEASE", employeeId: "A" }));
  expect(later.impact.candidate.publishable).toBe(true);
});

it("limits the whole monthly recommendation search while preserving exact impact", () => {
  const input = createDemoInput();
  const plan = generateRoster(input).plan!;
  const proposal = { type: "AVAILABILITY", event: { id: "monthly", employeeId: "E01", startDate: "2026-12-01",
    endDateExclusive: "2027-01-01", type: "COMP_OFF", active: true } };
  const ranked = simulateChange(plan, proposal, input);
  const exact = simulateChange(plan, proposal, input, { suggestBackups: false });
  if (!ranked.ok || !exact.ok) throw Error("Expected valid impact");
  expect(ranked.impact.search.limited).toBe(true);
  expect(ranked.impact.search.used).toBeLessThanOrEqual(ranked.impact.search.limit);
  expect(ranked.impact.candidate).toEqual(exact.impact.candidate);
  expect(ranked.impact.candidate.metrics.missingHeadcount).toBe(59);
});
