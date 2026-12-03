import { compare, conflict, groupBy, newSafetyErrors } from "./conflicts";
import { toAssignment } from "./constraints";
import { monday } from "./dates";
import { assignmentBlock, backupRank, compareBackups } from "./fill";
import { prepareInput, schemaConflicts } from "./input";
import type { Prepared } from "./input";
import { canonicalPlan, entryKey } from "./plan";
import { backupSelectionSchema, rosterPlanSchema } from "./schemas";
import type {
  BackupApplication, BackupCandidate, BackupRecommendations, BackupSelection, Conflict, CoverageGap,
  RecommendationSearch, RosterPlan, ValidationReport,
} from "./types";
import { emptyReport, validatePrepared } from "./validator";

function rejection(selection: CoverageGap & { employeeId?: string }, reason: string): Conflict {
  const explanation: Record<string, string> = {
    LOCKED: "The date is part of the existing historical roster.",
    NO_GAP: "There is no remaining coverage gap for this selection.",
    UNAUTHORIZED: "The employee has no active backup authorization for this responsibility.",
    NOT_WORKING: "The employee is unavailable or is not scheduled to work.",
    CLOSED: "The responsibility is closed or inactive.",
    CAPACITY: "The employee would exceed daily workload capacity.",
    SHIFT: "The duty conflicts with an exclusive window or incompatible group.",
    DUPLICATE: "The employee is already assigned to this responsibility.",
    INVALID_WORK: "The employee has conflicting or missing roster data.",
  };
  const code = reason === "LOCKED" ? "LOCK_VIOLATION" : reason === "CAPACITY" ? "CAPACITY_OVERLOAD" :
    reason === "SHIFT" ? "SHIFT_OVERLAP" : reason === "NOT_WORKING" ? "AVAILABILITY_CLASH" :
    reason === "CLOSED" ? "CLOSED_PROCESS_ASSIGNMENT" : reason === "DUPLICATE" ? "DUPLICATE_ASSIGNMENT" :
    reason === "UNAUTHORIZED" ? "UNAUTHORIZED_ASSIGNMENT" : "INVALID_CONFIGURATION";
  return conflict(code, ["backup", selection.date, selection.employeeId, selection.brandProcessId, reason],
    explanation[reason] ?? "The backup selection would introduce a roster conflict.",
    ["Select an available employee with active authorization and compatible workload."],
    { ...selection, reasonCode: reason });
}

function eligibility(context: Prepared, plan: RosterPlan, selection: BackupSelection) {
  const { date, employeeId, brandProcessId } = selection;
  const day = context.days.get(date);
  if (!day?.demand.get(brandProcessId)?.isOpen) return { reason: "CLOSED" };
  const matches = plan.entries.filter(row => row.date === date && row.employeeId === employeeId);
  if (matches.length !== 1) return { reason: "INVALID_WORK" };
  const row = matches[0];
  const allocation = day.byResponsibility.get(brandProcessId)?.find(item => item.employeeId === employeeId && item.type === "BACKUP");
  if (!allocation) return { reason: "UNAUTHORIZED" };
  const reason = assignmentBlock(day, row, allocation, date < context.input.asOfDate);
  return reason ? { reason } : { day, row, allocation };
}

type Application = { ok: true; plan: RosterPlan; validation: ValidationReport } | { ok: false; errors: Conflict[] };

function applyOne(
  context: Prepared, initial: RosterPlan, selection: BackupSelection, before: ValidationReport, requireGap: boolean,
): Application {
  if (requireGap && !before.coverage.some(row => row.date === selection.date && row.brandProcessId === selection.brandProcessId && row.deficit)) {
    return { ok: false, errors: [rejection(selection, "NO_GAP")] };
  }
  const plan = structuredClone(initial);
  const result = eligibility(context, plan, selection);
  if (!result.allocation) return { ok: false, errors: [rejection(selection, result.reason ?? "INVALID_WORK")] };
  result.row.assignments.push({ ...toAssignment(result.allocation), locked: true });
  const validation = validatePrepared(plan, context);
  const errors = newSafetyErrors(before, validation);
  return errors.length ? { ok: false, errors } : { ok: true, plan, validation };
}

export function reserveSearch(search: RecommendationSearch, cost = 1) {
  if (search.used + cost > search.limit) {
    search.limited = true;
    return false;
  }
  search.used += cost;
  return true;
}

export function finishSteps<T>(steps: Generator<void, T>): T {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

export function* recommendSteps(
  gap: CoverageGap, plan: RosterPlan, context: Prepared, report = validatePrepared(plan, context),
  search?: RecommendationSearch,
): Generator<void, BackupRecommendations> {
  const day = context.days.get(gap.date);
  const response: BackupRecommendations = { gap: { date: gap.date, brandProcessId: gap.brandProcessId }, candidates: [], blocked: [] };
  if (!day?.demand.get(gap.brandProcessId)?.isOpen) return { ...response, blocked: [{ reason: "CLOSED", count: 1 }] };
  const allAuthorized = day.byResponsibility.get(gap.brandProcessId) ?? [];
  const allocations = allAuthorized.filter(item => item.type === "BACKUP");
  const blocked = new Map<string, number>();
  if (!allocations.length) blocked.set("NO_ACTIVE_BACKUP", 1);
  const week = monday(gap.date);
  const rowsByWeek = groupBy(plan.entries.filter(row => monday(row.date) === week), row => row.employeeId);
  const eligible: ReturnType<typeof backupRank>[] = [];
  for (const allocation of allocations) {
    if (search && !reserveSearch(search)) break;
    yield;
    const selection = { ...response.gap, employeeId: allocation.employeeId };
    const result = eligibility(context, plan, selection);
    if (!result.allocation) {
      const reason = result.reason ?? "INVALID_WORK";
      blocked.set(reason, (blocked.get(reason) ?? 0) + 1);
      continue;
    }
    const preview = applyOne(context, plan, selection, report, false);
    if (!preview.ok) {
      blocked.set("EXISTING_CONFLICT", (blocked.get("EXISTING_CONFLICT") ?? 0) + 1);
      continue;
    }
    const weekLoad = (rowsByWeek.get(result.row.employeeId) ?? [])
      .reduce((sum, row) => sum + row.assignments.reduce((subtotal, item) => subtotal + item.cost, 0), 0);
    eligible.push(backupRank(day, result.row, allocation, weekLoad));
  }
  response.candidates = eligible.sort(compareBackups).slice(0, 3).map(item => item.candidate);
  response.blocked = [...blocked].sort(([a], [b]) => compare(a, b)).map(([reason, count]) => ({ reason, count }));
  return response;
}

export function recommendBackups(gap: CoverageGap, plan: unknown, input: unknown): BackupRecommendations {
  const context = prepareInput(input);
  const parsed = rosterPlanSchema.safeParse(plan);
  if (!context.ok || !parsed.success || parsed.data.month !== context.input.month) {
    return { gap, candidates: [], blocked: [{ reason: "INVALID_INPUT", count: 1 }] };
  }
  return finishSteps(recommendSteps(gap, parsed.data, context));
}

export function rankBackups(gap: CoverageGap, plan: unknown, input: unknown): BackupCandidate[] {
  return recommendBackups(gap, plan, input).candidates;
}

function* applyPreparedSteps(
  original: RosterPlan, selections: readonly BackupSelection[], context: Prepared, requireGap: boolean,
): Generator<void, BackupApplication> {
  const initial = validatePrepared(original, context);
  if (original.month !== context.input.month) return { ok: false, plan: original, validation: initial, errors: initial.conflicts };
  let plan = original;
  let validation = initial;
  const seen = new Set<string>();
  for (const selection of selections) {
    yield;
    const key = entryKey(selection) + JSON.stringify(selection.brandProcessId);
    if (seen.has(key)) {
      return { ok: false, plan: original, validation: initial, errors: [rejection(selection, "DUPLICATE")] };
    }
    seen.add(key);
    const result = applyOne(context, plan, selection, validation, requireGap);
    if (!result.ok) return { ok: false, plan: original, validation: initial, errors: result.errors };
    plan = result.plan;
    validation = result.validation;
  }
  return { ok: true, plan: canonicalPlan(plan), validation, applied: [...selections] };
}

export function applyPreparedBackups(...args: Parameters<typeof applyPreparedSteps>) {
  return finishSteps(applyPreparedSteps(...args));
}

export function* applyCombinedSteps(
  plan: unknown, selections: unknown, input: unknown,
): Generator<void, BackupApplication> {
  const context = prepareInput(input);
  if (!context.ok) return { ok: false, plan: null, validation: emptyReport(context.conflicts), errors: context.conflicts };
  const parsed = rosterPlanSchema.safeParse(plan);
  if (!parsed.success) {
    const errors = schemaConflicts(parsed.error, "plan");
    return { ok: false, plan: null, validation: emptyReport(errors), errors };
  }
  const selected = backupSelectionSchema.array().max(200).safeParse(selections);
  if (!selected.success) return { ok: false, plan: parsed.data, validation: validatePrepared(parsed.data, context), errors: schemaConflicts(selected.error, "backup selections") };
  return yield* applyPreparedSteps(parsed.data, selected.data, context, true);
}

export function applyCombinedBackups(...args: Parameters<typeof applyCombinedSteps>) {
  return finishSteps(applyCombinedSteps(...args));
}
