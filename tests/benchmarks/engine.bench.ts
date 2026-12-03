import { availableParallelism, cpus, release } from "node:os";
import { bench, describe } from "vitest";
import { createDemoInput } from "../../src/demo/seed";
import { generateRoster } from "../../src/engine";
import type { PlanningInput } from "../../src/engine";

function doubledSample(input: PlanningInput): PlanningInput {
  const duplicate = (id: string) => "copy-" + id;
  return {
    ...input,
    employees: [...input.employees, ...input.employees.map(row => ({ ...row, id: duplicate(row.id), podId: duplicate(row.podId) }))],
    pods: [...input.pods, ...input.pods.map(row => ({
      ...row, id: duplicate(row.id), leadEmployeeId: row.leadEmployeeId ? duplicate(row.leadEmployeeId) : undefined,
    }))],
    brands: [...input.brands, ...input.brands.map(row => ({ ...row, id: duplicate(row.id) }))],
    brandProcesses: [...input.brandProcesses, ...input.brandProcesses.map(row => ({
      ...row, id: duplicate(row.id), brandId: duplicate(row.brandId),
    }))],
    rules: [...input.rules, ...input.rules.map(row => ({ ...row, id: duplicate(row.id), brandProcessId: duplicate(row.brandProcessId) }))],
    overrides: [...input.overrides, ...input.overrides.map(row => ({
      ...row, brandId: duplicate(row.brandId), brandProcessId: row.brandProcessId ? duplicate(row.brandProcessId) : undefined,
    }))],
    allocations: [...input.allocations, ...input.allocations.map(row => ({
      ...row, id: duplicate(row.id), employeeId: duplicate(row.employeeId), brandProcessId: duplicate(row.brandProcessId),
    }))],
    availability: [...input.availability, ...input.availability.map(row => ({
      ...row, id: duplicate(row.id), employeeId: duplicate(row.employeeId),
    }))],
    guards: [...input.guards, ...input.guards.map(row => ({ ...row, employeeId: duplicate(row.employeeId) }))],
  };
}

describe("T31 full month generation", () => {
  const seed = createDemoInput();
  for (const input of [seed, doubledSample(seed)]) {
    const baseline = generateRoster(input);
    const metrics = baseline.validation.metrics;
    console.info(JSON.stringify({
      node: process.version, platform: process.platform, kernel: release(), processor: cpus()[0]?.model,
      availableParallelism: availableParallelism(), people: input.employees.length, brands: input.brands.length,
      responsibilities: input.brandProcesses.length, targetEntries: baseline.plan?.entries.length,
      requiredProcessDays: metrics.requiredProcessDays, requiredHeadcount: metrics.requiredHeadcount,
      missingHeadcount: metrics.missingHeadcount, outcome: baseline.outcome, ...baseline.diagnostics,
    }));
    const samples: number[] = [];
    bench(`${input.employees.length} employees / ${input.brands.length} brands`, () => {
      const started = performance.now();
      const result = generateRoster(input);
      samples.push(performance.now() - started);
      if (result.outcome !== "FEASIBLE" || !result.validation.publishable || result.validation.metrics.missingHeadcount) {
        throw new Error("Benchmark generated an invalid roster");
      }
    }, {
      time: 1500, warmupTime: 300, iterations: 20,
      setup: (_task, mode) => { if (mode === "run") samples.length = 0; },
      teardown: (_task, mode) => {
        if (mode !== "run" || !samples.length) return;
        const ordered = samples.slice().sort((a, b) => a - b);
        const percentile = (p: number) => Number(ordered[Math.ceil(ordered.length * p) - 1].toFixed(2));
        console.info(JSON.stringify({
          people: input.employees.length, samples: ordered.length, p50Millis: percentile(0.5), p95Millis: percentile(0.95),
        }));
      },
    });
  }
});
