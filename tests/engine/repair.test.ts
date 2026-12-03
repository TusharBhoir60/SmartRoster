import { expect, it } from "vitest";
import { auditFeasibility, generateRoster, validateRoster } from "../../src/engine";
import type { PlanningInput } from "../../src/engine";
import { allocation, tiny } from "../fixtures/tiny";

// Exhaustive single-day oracle for tiny fixtures with only backup allocations,
// no employment exclusions, and a minimum of one distinct employee per duty.
function feasibleByEnumeration(input: PlanningInput): boolean {
  const jobs = input.brandProcesses.flatMap(job => {
    const min = input.brands.find(brand => brand.id === job.brandId)!.minimum;
    return Array.from({ length: min }, (_, index) => ({ id: job.id, index }));
  });
  const people = new Map(input.employees.map(person => [person.id, person.dailyCapacity]));
  const occupied = new Map<string, Set<string>>();
  function place(index: number): boolean {
    const job = jobs[index];
    if (!job) return true;
    for (const allocation of input.allocations.filter(item => item.brandProcessId === job.id)) {
      const id = allocation.employeeId;
      const capacity = people.get(id) ?? 0;
      const work = occupied.get(id) ?? new Set<string>();
      if (work.has(job.id) || allocation.cost > capacity) continue;
      work.add(job.id);
      occupied.set(id, work);
      people.set(id, capacity - allocation.cost);
      if (place(index + 1)) return true;
      work.delete(job.id);
      people.set(id, capacity);
    }
    return false;
  }
  return place(0);
}

function repairFixture() {
  const input = tiny(["A", "B", "C"], ["J", "K", "L", "M", "N", "O"]);
  const costs: [string, string, number][] = [
    ["A", "J", 80], ["B", "J", 80], ["B", "K", 20], ["C", "K", 40],
    ["A", "L", 80], ["B", "L", 40], ["C", "L", 60], ["A", "M", 80], ["B", "M", 60],
    ["A", "N", 60], ["C", "N", 40], ["B", "O", 20], ["C", "O", 80],
  ];
  input.allocations = costs.map(([id, job, cost]) => allocation(id, job, cost, "BACKUP"));
  return input;
}

it("T19 moves backup work from an exactly covered duty as part of a verified compound repair", () => {
  const input = repairFixture();
  expect(feasibleByEnumeration(input)).toBe(true);
  const direct = generateRoster({ ...input, budget: { maxDepth: 0 } });
  expect(direct.outcome).toBe("UNRESOLVED");
  expect(direct.proofs).toEqual([]);
  expect(direct.validation.coverage.filter(row => row.deficit > 0).map(row => row.brandProcessId)).toEqual(["O"]);
  expect(direct.validation.coverage.every(item => item.actual <= item.required)).toBe(true);
  const repaired = generateRoster(input);
  expect(repaired.outcome).toBe("FEASIBLE");
  expect(repaired.diagnostics.repairStates).toBeGreaterThan(0);
  expect(validateRoster(repaired.plan, input).publishable).toBe(true);
  const capped = generateRoster({ ...input, budget: { maxPerConflict: 0, maxStates: 0 } });
  expect(capped.outcome).toBe("UNRESOLVED");
  expect(capped.diagnostics).toMatchObject({ repairStates: 0, budgetHit: true });
  expect(capped.proofs).toEqual([]);
  expect(generateRoster({ ...input, budget: { maxDepth: undefined, maxPerConflict: undefined, maxStates: undefined } })).toEqual(repaired);
});

it("T14 and T27 compare safe proof and solver outcomes with an exhaustive tiny oracle", () => {
  for (const minimum of [1, 2, 3]) {
    for (let mask = 0; mask < 16; mask++) {
      const input = tiny(["A", "B"], ["X", "Y"]);
      input.brands[0].minimum = minimum;
      input.allocations = [allocation("A", "X", 40, "BACKUP"), allocation("B", "X", 80, "BACKUP"),
        allocation("A", "Y", 60, "BACKUP"), allocation("B", "Y", 40, "BACKUP")].filter((_, index) => Boolean(mask & (1 << index)));
      const oracle = feasibleByEnumeration(input);
      const audit = auditFeasibility(input);
      const result = generateRoster(input);
      if (audit.proofs.length) expect(oracle).toBe(false);
      if (result.outcome === "FEASIBLE") {
        expect(oracle).toBe(true);
        expect(validateRoster(result.plan, input).publishable).toBe(true);
      }
      if (oracle) expect(result.outcome).toBe("FEASIBLE");
    }
  }
});
