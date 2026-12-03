import { describe, expect, it } from "vitest";
import { createDemoInput } from "../../src/demo/seed";
import { applyCombinedBackups, generateRoster, simulateChange, validateRoster } from "../../src/engine";
import type { Conflict, ImpactResult, PlanningInput } from "../../src/engine";
import { constructWitness } from "../fixtures/witness";
import { allocation, leave, target } from "../fixtures/tiny";

function requireImpact(result: ImpactResult) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.impact;
}
const gaps = (conflicts: Conflict[]) => conflicts.filter(item => item.code === "COVERAGE_GAP");
const base = createDemoInput();
const healthy = generateRoster(base);

describe("December demo dataset", () => {
  it("T01 validates the constructive witness and separately generated healthy work", () => {
    expect(base.employees).toHaveLength(32);
    expect(base.brands).toHaveLength(25);
    expect(base.pods).toHaveLength(4);
    expect(base.pods.map(pod => pod.leadEmployeeId)).toEqual(["E01", "E09", "E17", "E25"]);
    expect(base.pods.every(pod => base.employees.find(person => person.id === pod.leadEmployeeId)?.podId === pod.id)).toBe(true);
    expect(base.brandProcesses).toHaveLength(41);
    const mix = new Map<number, number>();
    for (const brand of base.brands) {
      const responsibilities = base.brandProcesses.filter(item => item.brandId === brand.id).map(item => item.id);
      const distinct = new Set(base.allocations.filter(item => item.type === "PRIMARY" && responsibilities.includes(item.brandProcessId)).map(item => item.employeeId)).size;
      mix.set(distinct, (mix.get(distinct) ?? 0) + 1);
    }
    expect(Object.fromEntries(mix)).toEqual({ 1: 20, 2: 3, 3: 2 });
    const witness = constructWitness();
    expect(witness.entries.flatMap(row => row.assignments)).toHaveLength(1251);
    expect(validateRoster(witness, base).publishable).toBe(true);
    expect(healthy.conflicts.filter(item => item.severity === "ERROR")).toEqual([]);
    expect(healthy.outcome).toBe("FEASIBLE");
    expect(healthy.proofs).toEqual([]);
    expect(healthy.plan?.entries).toHaveLength(992);
    const verified = validateRoster(healthy.plan, base);
    expect(verified.publishable).toBe(true);
    expect(verified.metrics).toMatchObject({ requiredProcessDays: 1179, requiredHeadcount: 1211,
      fullyCoveredProcessDays: 1179, missingHeadcount: 0, headcountFulfillment: 1 });
    expect(healthy.plan?.entries.flatMap(row => row.assignments)).toHaveLength(1251);
    expect(Math.max(...healthy.plan!.entries.map(row => row.assignments.reduce((sum, item) => sum + item.cost, 0)))).toBe(90);
  });

  it("T09 and T22 generate the flexible variant and repeatability holds under reordered inputs", () => {
    const flexible = createDemoInput(true);
    const forward = generateRoster(flexible);
    expect(forward.conflicts.filter(item => item.severity === "ERROR")).toEqual([]);
    expect(forward.outcome).toBe("FEASIBLE");
    expect(validateRoster(forward.plan, flexible).publishable).toBe(true);
    const reversed = Object.fromEntries(Object.entries(flexible).map(([key, value]) =>
      [key, Array.isArray(value) ? [...value].reverse() : value])) as PlanningInput;
    expect(generateRoster(reversed)).toEqual(forward);
  });

  it("T12 proves the structural scenario and preserves mandatory offs in its partial draft", () => {
    const input = createDemoInput();
    input.allocations = input.allocations.filter(item => !(item.type === "BACKUP" && item.brandProcessId.startsWith("B01-")));
    const result = generateRoster(input);
    expect(result.outcome).toBe("PROVEN_INFEASIBLE");
    expect(result.validation.publishable).toBe(false);
    expect(result.validation.metrics.missingHeadcount).toBe(8);
    expect(result.proofs).toContainEqual(expect.objectContaining({ kind: "WEEKLY_OFF_BOUND", required: 7, bound: 6 }));
    expect(gaps(result.conflicts)).toHaveLength(8);
    expect(result.plan?.entries.find(row => row.employeeId === "E01" && row.date === "2026-12-06")).toMatchObject({
      plannedStatus: "WEEKLY_OFF", assignments: [],
    });
  });

  it("T17 previews three cross-brand shortages and verifies the authorized combined resolution", () => {
    const original = structuredClone(healthy.plan!);
    const input = structuredClone(base);
    const report = requireImpact(simulateChange(healthy.plan, { type: "AVAILABILITY", event: leave("E01", target) }, input));
    expect(report.expectedRevision).toBe(0);
    expect(report.affectedResponsibilities.map(row => row.brandProcessId)).toEqual(["B01-CS", "B01-NDR", "B02-CS"]);
    expect(gaps(report.newConflicts).map(row => row.brandProcessId)).toEqual(["B01-CS", "B01-NDR", "B02-CS"]);
    expect(report.backups.map(row => row.candidates[0]?.employeeId)).toEqual(["E05", "E05", "E06"]);
    expect(report.proposedResolution.validation.publishable).toBe(true);
    expect(report.proposedResolution.selections).toHaveLength(3);
    const combined = applyCombinedBackups(report.candidatePlan, report.proposedResolution.selections, report.candidateInput);
    expect(combined.ok).toBe(true);
    expect(combined.validation.metrics.missingHeadcount).toBe(0);
    expect(healthy.plan).toEqual(original);
    expect(input).toEqual(base);
  });

  it("T13 distinguishes one and two absences among three CS employees", () => {
    const date = "2026-12-15";
    const first = requireImpact(simulateChange(healthy.plan, { type: "AVAILABILITY", event: leave("E27", date) }, base));
    const after = (report: typeof first, id: string) => report.candidate.coverage.find(row => row.date === date && row.brandProcessId === id);
    expect(after(first, "B24-CS")).toMatchObject({ actual: 2, deficit: 0 });
    expect(after(first, "B24-ACC")).toMatchObject({ actual: 0, deficit: 1 });
    expect(first.proposedResolution.validation.publishable).toBe(true);
    const second = requireImpact(simulateChange(first.candidatePlan, { type: "AVAILABILITY", event: leave("E28", date) }, first.candidateInput));
    expect(after(second, "B24-CS")).toMatchObject({ actual: 1, deficit: 1 });
    expect(after(second, "B24-ACC")).toMatchObject({ actual: 0, deficit: 1 });
    expect(gaps(second.newConflicts).map(row => row.brandProcessId)).toEqual(["B24-CS"]);
    expect(second.persistentConflicts.find(item => item.after.brandProcessId === "B24-ACC")?.change).toBe("UNCHANGED");
  });

  it("T32 schedules two permanent primary brands and reports impact even when one remains fully covered", () => {
    const input = createDemoInput();
    input.allocations.push(allocation("E21", "B22-CS", 40));
    const result = generateRoster(input);
    expect(result.outcome).toBe("FEASIBLE");
    const day = result.plan!.entries.find(row => row.employeeId === "E21" && row.date === target)!;
    expect(day.assignments.map(work => [work.brandProcessId, work.source])).toEqual([["B21-CS", "PRIMARY"], ["B22-CS", "PRIMARY"]]);
    expect(day.assignments.reduce((load, work) => load + work.cost, 0)).toBe(80);
    const report = requireImpact(simulateChange(result.plan, { type: "AVAILABILITY", event: leave("E21", target) }, input));
    expect(report.affectedResponsibilities.map(row => row.brandProcessId)).toEqual(["B21-CS", "B22-CS"]);
    expect(report.affectedResponsibilities.find(row => row.brandProcessId === "B22-CS")?.after?.deficit).toBe(0);
    expect(gaps(report.newConflicts).map(row => row.brandProcessId)).toEqual(["B21-CS"]);
  });

  it("T33 exposes changed client demand without replacing existing work and proposes a safe backup", () => {
    const snapshot = structuredClone(healthy.plan);
    const report = requireImpact(simulateChange(healthy.plan, {
      type: "COVERAGE_OVERRIDE", override: { brandId: "B21", brandProcessId: "B21-CS", date: target, minimum: 2 },
    }, base));
    expect(report.candidatePlan).toEqual(healthy.plan);
    expect(report.affectedResponsibilities).toMatchObject([{ brandProcessId: "B21-CS", before: { required: 1, actual: 1 },
      after: { required: 2, actual: 1, deficit: 1 } }]);
    expect(gaps(report.newConflicts)).toHaveLength(1);
    expect(report.proposedResolution.selections).toEqual([{ date: target, brandProcessId: "B21-CS", employeeId: "E22" }]);
    expect(report.proposedResolution.validation.publishable).toBe(true);
    expect(healthy.plan).toEqual(snapshot);
  });
});
