import { compare, newSafetyErrors } from "./conflicts";
import { toAssignment } from "./constraints";
import { monday } from "./dates";
import { cloneDraft, fillDraftDay, frozenRow, materializePrimary, mutableStatus, readDraft, toPlan, writeDraft } from "./draft";
import type { Draft } from "./draft";
import { assignmentBlock } from "./fill";
import { compareAssignments, compareDays, gapKey, weekPolicy } from "./plan";
import type { Conflict, Coverage, SearchDiagnostics, ValidationReport } from "./types";
import { validatePrepared } from "./validator";

type Trial = { draft: Draft; dates: string[] };
const policyError = (item: Conflict) => item.code === "CONSECUTIVE_WORK_LIMIT" || item.code === "WEEKLY_OFF_VIOLATION";

function worsenedCoverage(before: ValidationReport, after: ValidationReport): Coverage[] {
  const previous = new Map(before.coverage.map(row => [gapKey(row), row.deficit]));
  return after.coverage.filter(row => row.deficit > (previous.get(gapKey(row)) ?? 0));
}

function offSwap(draft: Draft, id: string, off: string, working: string): Trial {
  const dates = [off, working].sort(compare);
  const trial = cloneDraft(draft, dates);
  writeDraft(trial, id, off, "WORKING");
  writeDraft(trial, id, working, "WEEKLY_OFF");
  const workingRow = trial.rows.get(working)?.get(id);
  if (workingRow) workingRow.assignments = [];
  const offRow = trial.rows.get(off)?.get(id);
  if (offRow) materializePrimary(trial, trial.context.days.get(off)!, new Map([[id, offRow]]));
  return { draft: trial, dates };
}

function* swaps(
  draft: Draft, id: string, week: string, options: { makeWorking?: string; makeOff?: Set<string> },
): Generator<Trial> {
  const dates = weekPolicy(draft.context, id, week).dates;
  const mutable = dates.filter(date => mutableStatus(draft, id, date));
  const offs = mutable.filter(date => readDraft(draft, id, date) === "WEEKLY_OFF" &&
    (!options.makeWorking || date === options.makeWorking));
  const work = mutable.filter(date => readDraft(draft, id, date) === "WORKING" &&
    (!options.makeOff || options.makeOff.has(date)));
  for (const off of offs) for (const working of work) yield offSwap(draft, id, off, working);
}

function* gapTrials(draft: Draft, gap: Coverage): Generator<Trial> {
  const date = gap.date;
  const context = draft.context.days.get(date)!;
  const authorized = context.byResponsibility.get(gap.brandProcessId) ?? [];
  for (const id of authorized.map(item => item.employeeId).sort(compare)) {
    if (readDraft(draft, id, date) === "WEEKLY_OFF" && !context.exclusions.get(id)?.length) {
      yield* swaps(draft, id, monday(date), { makeWorking: date });
    }
  }
  for (const allocation of authorized) {
    if (allocation.type !== "BACKUP") continue;
    const id = allocation.employeeId;
    const row = draft.rows.get(date)?.get(id);
    if (!row) continue;
    const block = assignmentBlock(context, row, allocation, frozenRow(draft, row));
    if (block !== "CAPACITY" && block !== "SHIFT") continue;
    for (const throwaway of row.assignments.filter(item => !item.locked && item.source === "BACKUP").sort((a, b) => compare(a.brandProcessId, b.brandProcessId))) {
      const trial = cloneDraft(draft, [date]);
      const changed = trial.rows.get(date)!.get(id)!;
      changed.assignments = changed.assignments.filter(item => item.brandProcessId !== throwaway.brandProcessId);
      if (assignmentBlock(context, changed, allocation, false)) continue;
      changed.assignments.push(toAssignment(allocation));
      yield { draft: trial, dates: [date] };
    }
  }
}

export function repairDraft(initial: Draft, diagnostics: SearchDiagnostics): { draft: Draft; report: ValidationReport } {
  let draft = initial;
  let report = validatePrepared(toPlan(draft), draft.context);
  const budget = draft.context.budget;
  const visited = new Set<string>();
  // Count evaluations cumulatively for each conflict even after another move.
  const spent = new Map<string, number>();

  function evaluate(trial: Trial, key: string, priorDates: string[] = []): ValidationReport | undefined {
    if (diagnostics.repairStates >= budget.maxStates || (spent.get(key) ?? 0) >= budget.maxPerConflict) {
      diagnostics.budgetHit = true;
      return;
    }
    for (const date of trial.dates) if (trial.draft.rows.has(date)) fillDraftDay(trial.draft, date, diagnostics);
    const affected = [...new Set([...priorDates, ...trial.dates])].sort(compare);
    const fingerprint = JSON.stringify(affected.map(date => [
      date,
      [...(trial.draft.rows.get(date)?.values() ?? [])].sort(compareDays)
        .map(row => [row.employeeId, row.plannedStatus, row.assignments.slice().sort(compareAssignments)]),
      [...trial.draft.guards.values()].filter(guard => guard.date === date).sort(compareDays),
    ]));
    if (visited.has(fingerprint)) return;
    visited.add(fingerprint);
    spent.set(key, (spent.get(key) ?? 0) + 1);
    diagnostics.repairStates++;
    return validatePrepared(toPlan(trial.draft), draft.context);
  }

  if (!budget.maxDepth) return { draft, report };
  while (true) {
    visited.clear();
    let accepted: { draft: Draft; report: ValidationReport } | undefined;
    let fallback: typeof accepted;
    const basePolicyErrors = report.conflicts.filter(policyError).length;
    for (const error of report.conflicts.filter(item => item.code === "CONSECUTIVE_WORK_LIMIT")) {
      const id = error.employeeId!;
      const windowDates = new Set(draft.context.window.allDates.filter(date =>
        date >= error.relatedIds![0] && date <= error.relatedIds![1]));
      const weeks = [...new Set([...windowDates].map(monday))].filter(week => draft.context.window.weeks.includes(week));
      for (const week of weeks) {
        for (const trial of swaps(draft, id, week, { makeOff: windowDates })) {
          const next = evaluate(trial, error.key);
          if (next && !newSafetyErrors(report, next).length && next.conflicts.filter(policyError).length < basePolicyErrors) {
            const result = { draft: trial.draft, report: next };
            if (!worsenedCoverage(report, next).length) {
              accepted = result;
              break;
            }
            const errors = next.conflicts.filter(policyError).length;
            if (!fallback || errors < fallback.report.conflicts.filter(policyError).length ||
                (errors === fallback.report.conflicts.filter(policyError).length &&
                  next.metrics.missingHeadcount < fallback.report.metrics.missingHeadcount)) fallback = result;
          }
          if ((spent.get(error.key) ?? 0) >= budget.maxPerConflict || diagnostics.repairStates >= budget.maxStates) break;
        }
        if (accepted || (spent.get(error.key) ?? 0) >= budget.maxPerConflict || diagnostics.repairStates >= budget.maxStates) break;
      }
      if (accepted) break;
    }

    accepted ??= fallback;
    if (!accepted) {
      const baselineReport = report;
      const baselineTotal = report.metrics.missingHeadcount;
      const tryGap = (current: Draft, target: Coverage, key: string, depth: number, priorDates: string[]): typeof accepted => {
        for (const trial of gapTrials(current, target)) {
          const next = evaluate(trial, key, priorDates);
          if (next && !newSafetyErrors(baselineReport, next).length) {
            const worse = worsenedCoverage(baselineReport, next);
            if (!worse.length && next.metrics.missingHeadcount < baselineTotal) return { draft: trial.draft, report: next };
            if (worse.length && depth < budget.maxDepth) {
              const compounded = tryGap(trial.draft, worse[0], key, depth + 1, [...priorDates, ...trial.dates]);
              if (compounded) return compounded;
            }
          }
          if ((spent.get(key) ?? 0) >= budget.maxPerConflict || diagnostics.repairStates >= budget.maxStates) {
            diagnostics.budgetHit = true;
            break;
          }
        }
      };
      for (const gap of report.coverage.filter(row => row.deficit > 0)) {
        accepted = tryGap(draft, gap, gapKey(gap), 1, []);
        if (accepted || diagnostics.repairStates >= budget.maxStates) break;
      }
    }
    if (!accepted) return { draft, report };
    draft = accepted.draft;
    report = accepted.report;
  }
}
