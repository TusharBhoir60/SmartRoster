import { compare, keyOf } from "./conflicts";
import type { DayContext } from "./input";
import type { Allocation, Assignment } from "./types";

export function shiftConflict(a: Allocation, b: Allocation, incompatibleGroups: Set<string>): boolean {
  const timedOverlap = a.exclusiveStartMinute != null && b.exclusiveStartMinute != null &&
    a.exclusiveEndMinute != null && b.exclusiveEndMinute != null &&
    a.exclusiveStartMinute < b.exclusiveEndMinute && b.exclusiveStartMinute < a.exclusiveEndMinute;
  const aGroup = a.incompatibilityGroup;
  const bGroup = b.incompatibilityGroup;
  return timedOverlap || Boolean(aGroup && bGroup && incompatibleGroups.has(keyOf(...[aGroup, bGroup].sort(compare))));
}

export function workload(allocations: readonly Allocation[]): number {
  return allocations.reduce((sum, allocation) => sum + allocation.cost, 0);
}

export function toAssignment(allocation: Allocation): Assignment {
  return { allocationId: allocation.id, brandProcessId: allocation.brandProcessId, source: allocation.type, cost: allocation.cost };
}

export function authorizedAllocation(day: DayContext, employeeId: string, assignment: Assignment): Allocation | undefined {
  const allocation = day.allocations.get(assignment.allocationId);
  if (allocation && allocation.employeeId === employeeId && allocation.brandProcessId === assignment.brandProcessId) return allocation;
}

export function matchingAllocation(day: DayContext, employeeId: string, assignment: Assignment): Allocation | undefined {
  const allocation = authorizedAllocation(day, employeeId, assignment);
  if (allocation?.type === assignment.source && allocation.cost === assignment.cost) return allocation;
}
