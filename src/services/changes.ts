import { setImmediate as yieldToRequests } from "node:timers/promises";
import { simulateChangeSteps } from "../engine/simulator";
import { randomUUID } from "node:crypto";
import type { PrismaClient, RosterRun, Workspace } from "../generated/prisma/client";
import { applyCombinedSteps, reserveSearch } from "../engine/backup";
import { prepareInput, simulateChange } from "../engine";
import { gapKey, reconcileReleases } from "../engine/plan";
import type { BackupSelection, ImpactReport, PlanningInput, RosterPlan } from "../engine";
import { changeSchema, selectionSchema } from "../lib/contracts";
import type { Change, ChangePreview, RosterBase } from "../lib/contracts";
import { rethrowRecordCollision, storeHoliday, storeOverride } from "./config-store";
import type { DbTransaction } from "./config-store";
import { assertConfiguration } from "./configuration";
import { invalid, notFound, ServiceError, stale } from "./errors";
import { binding, evaluate } from "./roster";
import { planningContext, readPlan, readRosterMonth, storeDraft, summarize, withKnownGuards } from "./roster-store";
import { readWorkspace, writeWorkspace } from "./workspace";

function parseChange(value: unknown): Change {
  const parsed = changeSchema.safeParse(value);
  if (!parsed.success) return invalid("Check the fields for the proposed change.");
  return parsed.data;
}

async function openChange(tx: DbTransaction, workspace: Workspace, request: RosterBase, change: Change) {
  const roster = await readRosterMonth(tx, workspace.id, request.month);
  const run = roster?.draft ?? roster?.published ?? null;
  if (!run || run.id !== request.baseRunId) return stale();

  const input = await planningContext(tx, workspace, request.month, run);
  const plan = withKnownGuards(readPlan(run), input);
  if (change.type === "AVAILABILITY") {
    change = { ...change, event: { ...change.event, id: randomUUID() } };
  }
  if (change.type === "ALLOCATION") {
    const id = change.allocation.id;
    if (id === "new") change = { ...change, allocation: { ...change.allocation, id: randomUUID() } };
    else if (!input.allocations.some(row => row.id === id)) return notFound();
  }
  return { change, input, plan, run };
}

function unlock(plan: RosterPlan, input: PlanningInput, run: RosterRun, change: Extract<Change, { type: "UNLOCK" }>) {
  if (run.status !== "DRAFT" || change.date < input.asOfDate) {
    throw new ServiceError("VALIDATION_FAILED", "Only future dates in the current draft can be unlocked.");
  }
  const revised = structuredClone(plan);
  const context = prepareInput(input);
  if (context.ok) revised.releases = reconcileReleases(revised.releases, context);
  const rows = revised.entries.filter(row => row.date === change.date && row.employeeId === change.employeeId);
  if (rows.length !== 1) return notFound();
  const row = rows[0];
  if (change.brandProcessId) {
    const work = row.assignments.find(item => item.brandProcessId === change.brandProcessId);
    if (!work?.locked) return invalid("Select a locked assignment.");
    delete work.locked;
  } else {
    if (!row.locked) return invalid("Select a locked daily status.");
    delete row.locked;
  }
  const base = input.baseline ? structuredClone(input.baseline) : undefined;
  const baselineRow = base?.entries.find(item => item.date === row.date && item.employeeId === row.employeeId);
  if (baselineRow) {
    if (change.brandProcessId) {
      const work = baselineRow.assignments.find(item => item.brandProcessId === change.brandProcessId);
      if (work) delete work.locked;
    } else delete baselineRow.locked;
  }
  return { plan: revised, input: { ...input, baseline: base } };
}

function simulate(plan: RosterPlan, input: PlanningInput, change: Exclude<Change, { type: "UNLOCK" }>, suggestBackups = true) {
  const result = simulateChange(plan, change, input, { suggestBackups });
  if (!result.ok) throw new ServiceError("VALIDATION_FAILED", "Review the proposed change.", result.errors);
  return result.impact;
}

function parseSelections(value: unknown): BackupSelection[] {
  const parsed = selectionSchema.array().max(200).safeParse(value);
  if (!parsed.success) return invalid("Invalid backup selections.");
  return parsed.data;
}

async function runPreviewSteps<T>(steps: Generator<void, T>) {
  let step = steps.next();
  while (!step.done) {
    await yieldToRequests();
    step = steps.next();
  }
  return step.value;
}

function reviewSelections(impact: ImpactReport, selected: BackupSelection[], input = impact.candidateInput) {
  if (impact.requiresLockAcknowledgement && selected.length) {
    throw new ServiceError("VALIDATION_FAILED", "Acknowledge the affected future assignment locks before saving backups.");
  }
  const allowed = new Set(impact.affectedResponsibilities
    .filter(item => (item.after?.deficit ?? 0) > (item.before?.deficit ?? 0)).map(gapKey));
  if (selected.some(item => !allowed.has(gapKey(item)))) return invalid("Select coverage for a gap affected by this change.");
  return runPreviewSteps(applyCombinedSteps(impact.candidatePlan, selected, input));
}

export function previewChange(db: PrismaClient, token: string | undefined, value: RosterBase, proposed: unknown,
  selections?: unknown, suggestBackups = true): Promise<ChangePreview> {
  const request = binding(value);
  const change = parseChange(proposed);
  const selected = selections === undefined ? undefined : parseSelections(selections);
  return readWorkspace(db, token, async (tx, workspace) => {
    if (workspace.revision !== request.revision) return stale();
    return openChange(tx, workspace, request, change);
  }).then(async opened => {
    if (opened.change.type === "UNLOCK") {
      if (selected?.length) return invalid("Unlock the draft item before selecting backups.");
      unlock(opened.plan, opened.input, opened.run, opened.change);
      const metrics = evaluate(opened.plan, opened.input).validation.metrics;
      return { binding: request, safeToResolve: true, requiresLockAcknowledgement: false, baselineMetrics: metrics,
        candidateMetrics: metrics, affectedResponsibilities: [], newConflicts: [], resolvedConflicts: [],
        persistentConflicts: [], backups: [], suggestedSelections: [], selectionReview: { accepted: true, metrics, conflicts: [] } };
    }
    const steps = simulateChangeSteps(opened.plan, opened.change, opened.input, { suggestBackups: suggestBackups && selected === undefined });
    const result = await runPreviewSteps(steps);
    if (!result.ok) throw new ServiceError("VALIDATION_FAILED", "Review the proposed change.", result.errors);
    const impact = result.impact;
    if (selected && !reserveSearch(impact.search, selected.length + 1)) {
      throw new ServiceError("RATE_LIMITED", "Preview validation limit reached. Select fewer backups to review together.");
    }
    const selection = selected === undefined ? undefined : await reviewSelections(impact, selected);
    const resolution = selection?.validation ?? impact.proposedResolution.validation;
    return { binding: request, safeToResolve: selection?.ok !== false && resolution.publishable,
      requiresLockAcknowledgement: impact.requiresLockAcknowledgement, baselineMetrics: impact.baseline.metrics,
      candidateMetrics: impact.candidate.metrics,
      affectedResponsibilities: impact.affectedResponsibilities, newConflicts: impact.newConflicts,
      resolvedConflicts: impact.resolvedConflicts, persistentConflicts: impact.persistentConflicts,
      search: impact.search, backups: impact.backups, suggestedSelections: impact.proposedResolution.selections,
      selectionReview: { accepted: selection?.ok ?? !impact.requiresLockAcknowledgement, metrics: resolution.metrics,
        conflicts: selection && !selection.ok ? selection.errors : [] } };
  });
}

async function storeChange(tx: DbTransaction, workspaceId: string, change: Exclude<Change, { type: "UNLOCK" }>) {
  if (change.type === "AVAILABILITY") await tx.availability.create({ data: { ...change.event, workspaceId } });
  if (change.type === "COVERAGE_OVERRIDE") await storeOverride(tx, workspaceId, change.override, change.original, change.createOnly);
  if (change.type === "HOLIDAY") await storeHoliday(tx, workspaceId, change.holiday, change.originalDate);
  if (change.type === "ALLOCATION") {
    const data = { ...change.allocation, validTo: change.allocation.validTo ?? null,
      exclusiveStartMinute: change.allocation.exclusiveStartMinute ?? null, exclusiveEndMinute: change.allocation.exclusiveEndMinute ?? null,
      incompatibilityGroup: change.allocation.incompatibilityGroup ?? null };
    await tx.allocation.upsert({ where: { workspaceId_id: { workspaceId, id: data.id } },
      create: { ...data, workspaceId }, update: data });
  }
}

export function commitChange(db: PrismaClient, token: string | undefined, value: RosterBase, proposed: unknown, selections: unknown = []) {
  const request = binding(value);
  const change = parseChange(proposed);
  const picked = parseSelections(selections);
  return writeWorkspace(db, token, request.revision, async (tx, workspace) => {
    const opened = await openChange(tx, workspace, request, change);
    let plan: RosterPlan;
    let input: PlanningInput;
    if (opened.change.type === "UNLOCK") {
      if (picked.length) return invalid("Unlock the draft item before selecting backups.");
      ({ plan, input } = unlock(opened.plan, opened.input, opened.run, opened.change));
    } else {
      const impact = simulate(opened.plan, opened.input, opened.change, false);
      // The changed facts and revised roster are staged in the same transaction.
      await storeChange(tx, workspace.id, opened.change);
      const configuration = await assertConfiguration(tx, workspace);
      input = { ...impact.candidateInput, ...configuration, revision: workspace.revision };
      plan = impact.candidatePlan;
      if (picked.length) {
        const result = await reviewSelections(impact, picked, input);
        if (!result.ok) throw new ServiceError("VALIDATION_FAILED", "The selected backups cannot be applied together.", result.errors);
        plan = result.plan;
      }
    }
    const assessment = evaluate(plan, input);
    const run = await storeDraft(tx, workspace, input, plan, opened.run, assessment.outcome);
    return { revision: workspace.revision, run: summarize(run)!, report: assessment.validation };
  }).catch(rethrowRecordCollision);
}
