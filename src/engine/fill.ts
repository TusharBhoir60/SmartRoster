import { effectiveWorking, fixedOff } from "./availability";
import { compare, groupBy, keyOf } from "./conflicts";
import { authorizedAllocation, matchingAllocation, shiftConflict, toAssignment, workload } from "./constraints";
import type { DayContext } from "./input";
import type { Allocation, BackupCandidate, Demand, RosterEntry } from "./types";

export type CandidateBlock = "NOT_WORKING" | "LOCKED" | "DUPLICATE" | "CAPACITY" | "SHIFT" | "INVALID_WORK" | "CLOSED";

export function assignmentBlock(
  day: DayContext, row: RosterEntry, allocation: Allocation, locked: boolean, preservePrimary = false,
): CandidateBlock | undefined {
  const person = day.employees.get(row.employeeId);
  if (!day.demand.get(allocation.brandProcessId)?.isOpen) return "CLOSED";
  if (!person || fixedOff(person, day.date) || !effectiveWorking(row.plannedStatus, day.exclusions.get(row.employeeId) ?? [])) return "NOT_WORKING";
  if (locked) return "LOCKED";
  if (row.assignments.some(item => item.brandProcessId === allocation.brandProcessId)) return "DUPLICATE";

  const read = preservePrimary ? authorizedAllocation : matchingAllocation;
  const active = row.assignments.map(item => read(day, row.employeeId, item));
  if (!preservePrimary && active.some(item => !item || !day.demand.get(item.brandProcessId)?.isOpen)) return "INVALID_WORK";
  const allocations = [...new Map(active.flatMap(item => item ? [[item.brandProcessId, item]] as const : [])).values()];
  if (!preservePrimary && allocations.length !== active.length) return "INVALID_WORK";
  if (workload(allocations) + allocation.cost > person.dailyCapacity) return "CAPACITY";
  if (allocations.some((item, index) => shiftConflict(item, allocation, day.incompatibleGroups) ||
      allocations.slice(index + 1).some(other => shiftConflict(item, other, day.incompatibleGroups)))) return "SHIFT";
}

export function ledger(day: DayContext, rows: Map<string, RosterEntry>): Map<string, Set<string>> {
  const coverage = new Map<string, Set<string>>();
  for (const row of rows.values()) {
    const person = day.employees.get(row.employeeId);
    if (!person || fixedOff(person, day.date) || !effectiveWorking(row.plannedStatus, day.exclusions.get(row.employeeId) ?? [])) continue;
    const groups = groupBy(row.assignments, item => item.brandProcessId);
    const allocations = [...groups.values()].flatMap(items => {
      const authorized = items.map(item => authorizedAllocation(day, row.employeeId, item)).find(Boolean);
      return authorized ? [authorized] : [];
    });
    if (workload(allocations) > person.dailyCapacity ||
        allocations.some((a, index) => allocations.slice(index + 1).some(b => shiftConflict(a, b, day.incompatibleGroups)))) continue;
    for (const item of allocations) {
      const entries = groups.get(item.brandProcessId)!;
      if (!day.demand.get(item.brandProcessId)?.isOpen || entries.length !== 1 ||
          !matchingAllocation(day, row.employeeId, entries[0])) continue;
      const ids = coverage.get(item.brandProcessId) ?? new Set<string>();
      ids.add(row.employeeId);
      coverage.set(item.brandProcessId, ids);
    }
  }
  return coverage;
}

export function backupRank(
  day: DayContext, row: RosterEntry, allocation: Allocation, weekLoad: number,
) {
  const employeeId = row.employeeId;
  const demand = day.demand.get(allocation.brandProcessId)!;
  const person = day.employees.get(employeeId)!;
  const familiar = Boolean(day.byEmployee.get(employeeId)?.some(item => item.type === "PRIMARY" &&
    day.demand.get(item.brandProcessId)?.brandId === demand.brandId)) ||
    row.assignments.some(item => day.demand.get(item.brandProcessId)?.brandId === demand.brandId);
  const samePod = (day.byResponsibility.get(allocation.brandProcessId) ?? []).some(item =>
    item.type === "PRIMARY" && day.employees.get(item.employeeId)?.podId === person.podId);
  const remainingCapacity = person.dailyCapacity - row.assignments.reduce((sum, item) => sum + item.cost, 0) - allocation.cost;
  const candidate: BackupCandidate = {
    employeeId, allocationId: allocation.id, remainingCapacity,
    reasons: [
      "Active backup authorization and effectively working.",
      ...(familiar ? ["Already works on this brand."] : []),
      ...(samePod ? ["In the same pod as a primary owner."] : []),
      `${remainingCapacity} workload units remain after assignment.`,
    ],
  };
  return { allocation, candidate, familiar, samePod, weekLoad };
}

export type ScoredBackup = ReturnType<typeof backupRank>;
export function compareBackups(a: ScoredBackup, b: ScoredBackup): number {
  return Number(b.familiar) - Number(a.familiar) || Number(b.samePod) - Number(a.samePod) ||
    b.candidate.remainingCapacity - a.candidate.remainingCapacity || a.weekLoad - b.weekLoad ||
    compare(a.candidate.employeeId, b.candidate.employeeId);
}

export function fillDay(
  day: DayContext, rows: Map<string, RosterEntry>, options: {
    locked: (row: RosterEntry) => boolean;
    weekLoad?: (id: string) => number;
    checked?: () => void;
    retain?: Set<string>;
    prioritize?: string;
  },
): void {
  const coverage = ledger(day, rows);
  const requirements = [...day.demand.values()].filter(demand => demand.required > 0);
  while (true) {
    const gaps = requirements.flatMap(demand => {
      const id = demand.brandProcessId;
      const deficit = demand.required - (coverage.get(id)?.size ?? 0);
      if (deficit <= 0) return [];
      const eligible = (day.byResponsibility.get(id) ?? []).filter(allocation => {
        if (allocation.type !== "BACKUP") return false;
        options.checked?.();
        const row = rows.get(allocation.employeeId);
        return row && !assignmentBlock(day, row, allocation, options.locked(row));
      });
      return eligible.length ? [{ demand, deficit, eligible }] : [];
    });
    if (!gaps.length) return;
    const order = (a: Demand, b: Demand) => Number(b.brandProcessId === options.prioritize) - Number(a.brandProcessId === options.prioritize);
    gaps.sort((a, b) => order(a.demand, b.demand) || a.eligible.length - b.eligible.length ||
      b.deficit - a.deficit || compare(a.demand.brandProcessId, b.demand.brandProcessId));
    const gap = gaps[0];
    const constrainedCost = (allocation: Allocation) => gaps.slice(1).reduce((sum, other) => {
      const competing = other.eligible.find(item => item.employeeId === allocation.employeeId);
      if (!competing) return sum;
      const row = rows.get(allocation.employeeId)!;
      const occupied = row.assignments.reduce((total, item) => total + item.cost, 0);
      const capacity = day.employees.get(allocation.employeeId)!.dailyCapacity;
      const blocks = occupied + competing.cost + allocation.cost > capacity ||
        shiftConflict(competing, allocation, day.incompatibleGroups);
      return sum + (blocks ? Math.max(1, other.deficit + 1 - other.eligible.length) : 0);
    }, 0);
    const candidates = gap.eligible.map(allocation => ({
      ...backupRank(day, rows.get(allocation.employeeId)!, allocation, options.weekLoad?.(allocation.employeeId) ?? 0),
      starvation: constrainedCost(allocation),
      retained: options.retain?.has(keyOf(allocation.employeeId, allocation.id)) ?? false,
    }));
    candidates.sort((a, b) => a.starvation - b.starvation || Number(b.retained) - Number(a.retained) || compareBackups(a, b));
    const chosen = candidates[0].allocation;
    rows.get(chosen.employeeId)!.assignments.push(toAssignment(chosen));
    const id = gap.demand.brandProcessId;
    const covered = coverage.get(id) ?? new Set<string>();
    covered.add(chosen.employeeId);
    coverage.set(id, covered);
  }
}
