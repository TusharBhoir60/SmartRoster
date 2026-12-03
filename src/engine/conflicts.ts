import type { Conflict, ConflictCode, ValidationReport } from "./types";

export const keyOf = (...parts: (string | number | undefined | null)[]): string => JSON.stringify(parts);
export const compare = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
export const byId = <T extends { id: string }>(a: T, b: T): number => compare(a.id, b.id);

export function conflict(
  code: ConflictCode,
  identity: (string | number | undefined | null)[],
  message: string,
  suggestedActions: string[],
  fields: Omit<Partial<Conflict>, "key" | "code" | "message" | "suggestedActions"> = {},
): Conflict {
  return { key: keyOf(code, ...identity), code, severity: "ERROR", message, suggestedActions, ...fields };
}

export function sortedConflicts(conflicts: Conflict[]): Conflict[] {
  return [...new Map(conflicts.map(item => [item.key, item])).values()].sort((a, b) => compare(a.key, b.key));
}

export function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = key(item);
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  return groups;
}

export function magnitude(item: Conflict): number {
  if (item.deficit !== undefined) return item.deficit;
  if (item.actual !== undefined && item.required !== undefined) return Math.abs(item.actual - item.required);
  return 0;
}

export function newSafetyErrors(before: ValidationReport, after: ValidationReport): Conflict[] {
  const known = new Map(before.conflicts.map(item => [item.key, item]));
  return after.conflicts.filter(item => {
    const previous = known.get(item.key);
    return item.severity === "ERROR" && item.code !== "COVERAGE_GAP" &&
      (!previous || previous.severity !== "ERROR" || magnitude(item) > magnitude(previous));
  });
}
