import { fixedOff } from "./availability";
import { compare, conflict, keyOf, sortedConflicts } from "./conflicts";
import { monday } from "./dates";
import { prepareInput } from "./input";
import type { Prepared } from "./input";
import { baselineIndex, immutableGuard, statusLocked, weekPolicy } from "./plan";
import type { Allocation, Conflict, FeasibilityReport, Proof } from "./types";

export function auditFeasibility(input: unknown): FeasibilityReport {
  const context = prepareInput(input);
  return context.ok ? auditPrepared(context) : { proofs: [], conflicts: context.conflicts };
}

export function auditPrepared(context: Prepared): FeasibilityReport {
  const proofs: Proof[] = [];
  const conflicts: Conflict[] = [];
  const baseline = baselineIndex(context);
  const groups = new Map<string, { week: string; id: string; required: number; days: Map<string, number> }>();

  const possible = (allocation: Allocation, date: string): boolean => {
    const day = context.days.get(date)!;
    const employee = day.employees.get(allocation.employeeId)!;
    const row = baseline.get(keyOf(employee.id, date));
    return !fixedOff(employee, date) && !day.exclusions.get(employee.id)?.length &&
      (!statusLocked(row, context.input.asOfDate) || row?.plannedStatus === "WORKING");
  };
  for (const date of context.window.dates) {
    const day = context.days.get(date)!;
    for (const demand of day.demand.values()) {
      if (!demand.required) continue;
      const eligible = (day.byResponsibility.get(demand.brandProcessId) ?? []).filter(item => possible(item, date));
      const ids = [...new Set(eligible.map(item => item.employeeId))].sort(compare);
      if (ids.length < demand.required) proofs.push({
        kind: "DAILY_AUTHORIZED_BOUND", date, brandProcessId: demand.brandProcessId,
        required: demand.required, bound: ids.length, deficit: demand.required - ids.length, eligibleEmployeeIds: ids,
        assumptions: ["All active primary and backup authorizations are considered.", "Flexible offs and conflicting duties are ignored."],
      });
      const primary = eligible.filter(item => item.type === "PRIMARY").length;
      if (primary < demand.required && ids.length >= demand.required) conflicts.push(conflict(
        "PRIMARY_ONLY_SHORTAGE", [date, demand.brandProcessId],
        `${demand.brandProcessId} needs ${demand.required} staff on ${date}. At most ${primary} primary staff can work, so authorized backup coverage is needed.`,
        ["Review temporary coverage from authorized backups."],
        { ...demand, actual: primary, deficit: demand.required - primary, severity: "WARNING" },
      ));
      const week = monday(date);
      const key = keyOf(week, demand.brandProcessId);
      const group = groups.get(key) ?? { week, id: demand.brandProcessId, required: 0, days: new Map<string, number>() };
      group.required += demand.required;
      for (const employeeId of ids) group.days.set(employeeId, (group.days.get(employeeId) ?? 0) + 1);
      groups.set(key, group);
    }
  }
  for (const group of groups.values()) {
    let bound = 0;
    let uncertain = false;
    for (const [id, eligibleDays] of group.days) {
      const policy = weekPolicy(context, id, group.week);
      if (policy.dates.some(date => date < context.window.start && !immutableGuard(context, id, date))) {
        uncertain = true;
        break;
      }
      bound += Math.min(eligibleDays, policy.dates.length - policy.target);
    }
    if (!uncertain && bound < group.required) proofs.push({
      kind: "WEEKLY_OFF_BOUND", weekStart: group.week, brandProcessId: group.id,
      required: group.required, bound, deficit: group.required - bound, eligibleEmployeeIds: [...group.days.keys()].sort(compare),
      assumptions: ["Only target-month demand is summed.", "Each eligible employee can work at most employed days minus designated offs.",
        "Capacity, simultaneous duties and streak limits are ignored."],
    });
  }
  proofs.sort((a, b) => compare(keyOf(a.date ?? a.weekStart, a.brandProcessId, a.kind), keyOf(b.date ?? b.weekStart, b.brandProcessId, b.kind)));
  for (const proof of proofs) {
    const period = proof.date ?? `the week of ${proof.weekStart}`;
    conflicts.push(conflict("STRUCTURAL_INFEASIBILITY", [proof.kind, proof.date ?? proof.weekStart, proof.brandProcessId],
      `${proof.brandProcessId} requires ${proof.required} employee slots on ${period}, but at most ${proof.bound} are possible under existing authorizations and off rules.`,
      ["Arrange additional trained, authorized staffing or review the configured demand and compulsory rules."],
      { date: proof.date, weekStart: proof.weekStart, brandProcessId: proof.brandProcessId, required: proof.required,
        actual: proof.bound, deficit: proof.deficit, proof, reasonCode: proof.kind }));
  }
  return { proofs, conflicts: sortedConflicts(conflicts) };
}
