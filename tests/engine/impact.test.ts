import { expect, it } from "vitest";
import { applyCombinedBackups, generateRoster, simulateChange } from "../../src/engine";
import { allocation, leave, target, tiny } from "../fixtures/tiny";

it("T18 updates headroom after every selection and returns the original plan if the combination is unsafe", () => {
  const input = tiny(["A", "B"], ["X", "Y", "Z"]);
  input.allocations = [allocation("A", "X", 40), allocation("A", "Y", 40), allocation("B", "Z", 40),
    allocation("B", "X", 40, "BACKUP"), allocation("B", "Y", 40, "BACKUP")];
  const initial = generateRoster(input);
  expect(initial.outcome).toBe("FEASIBLE");
  const preview = simulateChange(initial.plan, { type: "AVAILABILITY", event: leave("A", target) }, input);
  if (!preview.ok) throw new Error(JSON.stringify(preview.errors));
  const impact = preview.impact;
  expect(impact.backups.map(row => row.candidates[0]?.remainingCapacity)).toEqual([20, 20]);
  expect(impact.proposedResolution.selections).toHaveLength(1);
  expect(impact.proposedResolution.validation.metrics.missingHeadcount).toBe(1);
  const selections = ["X", "Y"].map(brandProcessId => ({ employeeId: "B", brandProcessId, date: target }));
  for (const selected of selections) {
    expect(applyCombinedBackups(impact.candidatePlan, [selected], impact.candidateInput).ok).toBe(true);
  }
  const combined = applyCombinedBackups(impact.candidatePlan, selections, impact.candidateInput);
  expect(combined).toMatchObject({ ok: false, errors: [{ code: "CAPACITY_OVERLOAD" }] });
  expect(combined.plan).toEqual(impact.candidatePlan);
  expect(combined.validation.metrics.missingHeadcount).toBe(2);
});

it("T17/T21 separates persistent shortages by magnitude, preserves the baseline and supports an event without backups", () => {
  const input = tiny(["A"], ["X", "Y"]);
  input.brands[0].minimum = 2;
  input.allocations = [allocation("A", "X", 40)];
  const initial = generateRoster(input);
  const before = structuredClone(initial.plan);
  const preview = simulateChange(initial.plan, { type: "AVAILABILITY", event: leave("A", target) }, input);
  if (!preview.ok) throw new Error(JSON.stringify(preview.errors));
  const impact = preview.impact;
  expect(impact.newConflicts).toEqual([]);
  expect(impact.persistentConflicts.filter(row => row.after.code === "COVERAGE_GAP").map(row =>
    [row.after.brandProcessId, row.change, row.before.deficit, row.after.deficit])).toEqual([
    ["X", "WORSENED", 1, 2], ["Y", "UNCHANGED", 1, 1],
  ]);
  expect(impact.proposedResolution.selections).toEqual([]);
  expect(impact.candidateInput.availability).toContainEqual(leave("A", target));
  expect(impact.candidate.publishable).toBe(false);
  expect(initial.plan).toEqual(before);

  const reduced = simulateChange(initial.plan, { type: "COVERAGE_OVERRIDE",
    override: { brandId: "X", brandProcessId: "X", date: target, minimum: 1 } }, input);
  expect(reduced).toMatchObject({ ok: true, impact: {
    resolvedConflicts: [{ code: "COVERAGE_GAP", brandProcessId: "X" }],
  } });
});
