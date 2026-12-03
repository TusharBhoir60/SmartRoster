import type { PrismaClient } from "../generated/prisma/client";
import { auditFeasibility, generateRoster, validateRoster } from "../engine";
import type { PlanningInput, RosterOutcome, RosterPlan } from "../engine";
import { configurationSchema } from "../engine/schemas";
import { month as monthSchema, rosterBaseSchema } from "../lib/contracts";
import type { RosterBase, RosterMode, RosterView } from "../lib/contracts";
import { readConfiguration } from "./config-store";
import { invalid, notFound, ServiceError, stale } from "./errors";
import { planningContext, readPlan, readRosterMonth, readSnapshot, storeDraft, summarize, withKnownGuards } from "./roster-store";
import { readWorkspace, writeWorkspace } from "./workspace";

export function binding(value: RosterBase) {
  const result = rosterBaseSchema.safeParse(value);
  if (!result.success) return invalid("Invalid month, revision or roster version.");
  return result.data;
}

export function evaluate(plan: RosterPlan, input: PlanningInput) {
  const validation = validateRoster(plan, input);
  const audit = auditFeasibility(input);
  const valid = validation.publishable && audit.proofs.length === 0;
  const outcome: Exclude<RosterOutcome, "INVALID_INPUT"> = audit.proofs.length ? "PROVEN_INFEASIBLE"
    : !validation.boundaryComplete ? "INCOMPLETE_CONTEXT" : valid ? "FEASIBLE" : "UNRESOLVED";
  return { validation: { ...validation, publishable: valid }, audit, outcome };
}

export function getRoster(db: PrismaClient, token: string | undefined, month: string, mode: RosterMode = "draft", version?: number): Promise<RosterView> {
  if (!monthSchema.safeParse(month).success) return invalid("Select a valid month.");
  return readWorkspace(db, token, async (tx, workspace) => {
    const roster = await readRosterMonth(tx, workspace.id, month);
    const base = roster?.draft ?? roster?.published ?? null;
    const versions = await tx.rosterRun.findMany({ where: { workspaceId: workspace.id, month, status: "PUBLISHED" },
      orderBy: { version: "desc" }, select: { id: true, version: true, status: true, parentRunId: true, publishedAt: true, inputRevision: true, outcome: true },
      take: 50 });
    let selected = mode === "draft" ? base : roster?.published;
    if (mode === "published" && version !== undefined) {
      selected = await tx.rosterRun.findFirst({ where: { workspaceId: workspace.id, month, version, status: "PUBLISHED" } });
      if (!selected) notFound();
    }
    const shared = { revision: workspace.revision, month, asOfDate: workspace.asOfDate, mode, baseRunId: base?.id ?? null,
      draft: summarize(roster?.draft), published: summarize(roster?.published), publishedVersions: versions.map(row => summarize(row)!) };
    if (!selected) return { ...shared, selected: null, plan: null, config: await readConfiguration(tx, workspace),
      report: null, diagnostics: [], canPublish: false };
    const stored = readPlan(selected);
    const input = mode === "published" ? readSnapshot(selected) : await planningContext(tx, workspace, month, selected);
    if (mode === "published" && input.historical) input.baseline = stored;
    const plan = mode === "published" ? stored : withKnownGuards(stored, input);
    const assessment = evaluate(plan, input);
    return { ...shared, selected: summarize(selected), config: configurationSchema.parse(input), historical: input.historical, plan,
      report: assessment.validation, diagnostics: assessment.audit.conflicts,
      canPublish: mode === "draft" && selected.status === "DRAFT" && selected.inputRevision === workspace.revision && assessment.validation.publishable };
  });
}

export function generateMonth(db: PrismaClient, token: string | undefined, value: RosterBase) {
  const request = binding(value);
  return writeWorkspace(db, token, request.revision, async (tx, workspace) => {
    const roster = await readRosterMonth(tx, workspace.id, request.month);
    const base = roster?.draft ?? roster?.published ?? null;
    if ((base?.id ?? null) !== request.baseRunId) return stale();
    const input = await planningContext(tx, workspace, request.month, base);
    const result = generateRoster(input);
    if (!result.plan || result.outcome === "INVALID_INPUT") {
      throw new ServiceError("VALIDATION_FAILED", "Generation needs a valid configuration.", result.conflicts);
    }
    // Independent server validation also runs for a fresh generator result.
    const assessment = evaluate(result.plan, input);
    if (assessment.validation.publishable !== result.validation.publishable) {
      throw new ServiceError("VALIDATION_FAILED", "Independent validation disagreed with the generation result.");
    }
    const run = await storeDraft(tx, workspace, input, result.plan, base, result.outcome);
    return { revision: workspace.revision, run: summarize(run)!, diagnostics: result.diagnostics, report: assessment.validation };
  }, true);
}

export function publishMonth(db: PrismaClient, token: string | undefined, value: RosterBase) {
  const request = binding(value);
  return writeWorkspace(db, token, request.revision, async (tx, workspace) => {
    const roster = await readRosterMonth(tx, workspace.id, request.month);
    const draft = roster?.draft;
    if (!draft || draft.status !== "DRAFT" || draft.id !== request.baseRunId) return stale();
    const input = await planningContext(tx, workspace, request.month, draft);
    const stored = readPlan(draft);
    const assessment = evaluate(withKnownGuards(stored, input), input);
    if (!assessment.validation.publishable) throw new ServiceError("VALIDATION_FAILED",
      "Resolve mandatory conflicts before publishing this draft.", [...assessment.validation.conflicts, ...assessment.audit.conflicts]);
    const frozen = readSnapshot(draft);
    if (frozen.historical) frozen.baseline = stored;
    if (!evaluate(stored, frozen).validation.publishable) {
      throw new ServiceError("VALIDATION_FAILED", "The stored draft snapshot could not be independently verified.");
    }
    if (draft.inputRevision !== request.revision) {
      throw new ServiceError("STALE_REVISION", "Configuration changed since the draft was saved. Generate or save a reviewed revision before publishing.");
    }
    const published = await tx.rosterRun.update({ where: { workspaceId_month_id: { workspaceId: workspace.id, month: request.month, id: draft.id } },
      data: { status: "PUBLISHED", publishedAt: new Date() } });
    await tx.rosterMonth.update({ where: { workspaceId_month: { workspaceId: workspace.id, month: request.month } },
      data: { publishedRunId: published.id, draftRunId: null } });
    return { revision: workspace.revision, run: summarize(published)! };
  });
}
