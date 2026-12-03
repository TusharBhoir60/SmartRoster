import { conflict, sortedConflicts } from "./conflicts";
import { fillDraftDay, initializeDraft, materializePrimary, toPlan } from "./draft";
import { auditPrepared } from "./feasibility";
import { prepareInput } from "./input";
import { placeWeeklyOffs } from "./offs";
import { repairDraft } from "./repair";
import type { RosterPlan, RosterResult, SearchDiagnostics } from "./types";
import { emptyReport } from "./validator";

export function generateRoster(input: unknown, baseline?: RosterPlan): RosterResult {
  const diagnostics: SearchDiagnostics = { candidateChecks: 0, repairStates: 0, budgetHit: false };
  const context = prepareInput(input, baseline);
  if (!context.ok) {
    return { outcome: "INVALID_INPUT", plan: null, proofs: [], conflicts: context.conflicts,
      validation: emptyReport(context.conflicts), diagnostics };
  }

  const audit = auditPrepared(context);
  const draft = initializeDraft(context);
  placeWeeklyOffs(draft, diagnostics);
  for (const [date, rows] of draft.rows) materializePrimary(draft, context.days.get(date)!, rows);
  for (const date of context.window.dates) fillDraftDay(draft, date, diagnostics);
  const repaired = repairDraft(draft, diagnostics);
  const validation = repaired.report;
  const issues = [...validation.conflicts, ...audit.conflicts];
  if (diagnostics.budgetHit) issues.push(conflict("SEARCH_BUDGET_EXHAUSTED", [context.input.month],
    "The bounded repair search reached its configured limit.", ["Review the remaining conflicts and adjust staffing where needed."],
    { severity: "WARNING" }));
  const outcome = audit.proofs.length ? "PROVEN_INFEASIBLE" : !validation.boundaryComplete ? "INCOMPLETE_CONTEXT" :
    validation.publishable ? "FEASIBLE" : "UNRESOLVED";
  return { outcome, plan: toPlan(repaired.draft),
    validation: audit.proofs.length && validation.publishable ? { ...validation, publishable: false } : validation,
    proofs: audit.proofs, conflicts: sortedConflicts(issues), diagnostics };
}
