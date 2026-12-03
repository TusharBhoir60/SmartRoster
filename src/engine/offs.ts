import { fixedOff } from "./availability";
import { compare, keyOf } from "./conflicts";
import { addDays, daysBetween, monday, weekday } from "./dates";
import { frozenRow, materializePrimary, mutableStatus, readDraft, writeDraft } from "./draft";
import type { Draft } from "./draft";
import { fillDay, ledger } from "./fill";
import { outerGuardLimit, weekPolicy, workingOn, workWindows } from "./plan";
import type { PlannedStatus, SearchDiagnostics } from "./types";

export function placeWeeklyOffs(draft: Draft, diagnostics: SearchDiagnostics): void {
  const { context } = draft;
  for (const week of context.window.weeks) {
    const policies = new Map(context.people.map(id => [id, weekPolicy(context, id, week)]));
    while (true) {
      const needs = [...policies].flatMap(([id, policy]) => {
        const remaining = policy.target - policy.dates.filter(date => readDraft(draft, id, date) === "WEEKLY_OFF").length;
        const candidates = policy.dates.filter(date => readDraft(draft, id, date) === "WORKING" && mutableStatus(draft, id, date));
        const obligations = candidates.reduce((sum, date) => {
          const day = context.days.get(date)!;
          return sum + (day.byEmployee.get(id) ?? []).filter(item => item.type === "PRIMARY" && day.demand.get(item.brandProcessId)?.required).length;
        }, 0);
        return remaining > 0 && candidates.length ? [{ id, candidates, obligations }] : [];
      });
      if (!needs.length) break;
      needs.sort((a, b) => a.candidates.length - b.candidates.length || b.obligations - a.obligations || compare(a.id, b.id));
      const { id, candidates } = needs[0];
      const preferred = policies.get(id)!.preferred;
      const alreadyPreferred = policies.get(id)!.dates.some(date => readDraft(draft, id, date) === "WEEKLY_OFF" && preferred.includes(weekday(date)));
      const scores = candidates.map(date => {
        const [existingDeficit, existingEmpty] = projectedDeficit(draft, date, diagnostics);
        writeDraft(draft, id, date, "WEEKLY_OFF");
        const streak = unavoidableStreaks(draft, id, week);
        const [deficit, empty] = projectedDeficit(draft, date, diagnostics);
        writeDraft(draft, id, date, "WORKING");
        const key = keyOf(id, date);
        const retained = (draft.baseline.get(key)?.plannedStatus ?? context.guards.get(key)?.plannedStatus) === "WEEKLY_OFF";
        return { date, streak, deficit: deficit - existingDeficit, empty: empty - existingEmpty, preferred: !alreadyPreferred && preferred.includes(weekday(date)),
          fairness: priorOffCount(draft, id, date), retained };
      });
      scores.sort((a, b) => (a.streak === b.streak ? 0 : a.streak < b.streak ? -1 : 1) ||
        a.deficit - b.deficit || a.empty - b.empty || Number(b.preferred) - Number(a.preferred) ||
        a.fairness - b.fairness || Number(b.retained) - Number(a.retained) || compare(a.date, b.date));
      writeDraft(draft, id, scores[0].date, "WEEKLY_OFF");
    }
  }
  reserveOuterGuards(draft);
}

function reserveOuterGuards(draft: Draft): void {
  const { context } = draft;
  for (const id of context.people) {
    for (const window of workWindows(context, id)) {
      if (!window.dates.every(date => workingOn(context, id, date, (employee, day) => readDraft(draft, employee, day)))) continue;
      const reserve = window.dates.slice().reverse().find(date => {
        const week = monday(date);
        const limit = outerGuardLimit(context, id, week);
        return limit !== undefined && mutableStatus(draft, id, date) &&
          daysBetween(week, addDays(week, 7)).filter(day => readDraft(draft, id, day) === "WEEKLY_OFF").length < limit;
      });
      if (reserve) writeDraft(draft, id, reserve, "WEEKLY_OFF");
    }
  }
}

function priorOffCount(draft: Draft, id: string, date: string): number {
  let count = 0;
  for (let prior = addDays(date, -7); prior >= draft.context.window.guardStart; prior = addDays(prior, -7)) {
    if (readDraft(draft, id, prior) === "WEEKLY_OFF") count++;
  }
  return count;
}

function projectedDeficit(draft: Draft, date: string, diagnostics: SearchDiagnostics): [number, number] {
  const day = draft.context.days.get(date)!;
  const target = draft.rows.get(date);
  if (!target) return [0, 0];
  const rows = structuredClone(target);
  materializePrimary(draft, day, rows);
  fillDay(day, rows, { locked: row => frozenRow(draft, row), checked: () => { diagnostics.candidateChecks++; } });
  const coverage = ledger(day, rows);
  let deficit = 0;
  let empty = 0;
  for (const demand of day.demand.values()) {
    if (!demand.required) continue;
    const actual = coverage.get(demand.brandProcessId)?.size ?? 0;
    deficit += Math.max(0, demand.required - actual);
    if (!actual) empty++;
  }
  return [deficit, empty];
}

// Compute the best possible remaining streak count for one employee. The
// states track current streak and designated offs in the current week.
function unavoidableStreaks(draft: Draft, id: string, placingWeek: string): number {
  const { context } = draft;
  const targets = new Map(context.window.weeks.map(week => [week, weekPolicy(context, id, week).target]));
  let states = [{ streak: 0, offs: 0, errors: 0 }];
  for (const date of context.window.allDates) {
    const day = context.days.get(date)!;
    const person = day.employees.get(id);
    const observed = readDraft(draft, id, date);
    const week = monday(date);
    const target = targets.get(week);
    const upper = target ?? outerGuardLimit(context, id, week);
    const lastDayOfWeek = weekday(date) === 7;
    const mayPlace = week >= placingWeek && upper !== undefined && observed === "WORKING" && mutableStatus(draft, id, date);
    let choices: (PlannedStatus | undefined)[];
    if (!person) choices = [undefined];
    else if (observed === undefined) choices = fixedOff(person, date) ? ["WEEKLY_OFF"] :
      target === undefined ? ["NON_WORKING"] : ["NON_WORKING", "WEEKLY_OFF"];
    else choices = mayPlace ? [observed, "WEEKLY_OFF"] : [observed];
    const next = new Map<string, (typeof states)[number]>();
    for (const state of states) {
      for (const choice of choices) {
        const offs = state.offs + Number(choice === "WEEKLY_OFF" && upper !== undefined);
        if ((upper !== undefined && offs > upper) || (target !== undefined && lastDayOfWeek && offs !== target)) continue;
        const streak = choice === "WORKING" && !day.exclusions.get(id)?.length ? state.streak + 1 : 0;
        const limit = person?.maxConsecutiveWorkDays ?? 14;
        const violates = streak > limit && date >= context.window.start && addDays(date, -limit) < context.window.end;
        const node = { offs: lastDayOfWeek ? 0 : offs, streak, errors: state.errors + Number(violates) };
        const key = keyOf(node.streak, node.offs);
        const previous = next.get(key);
        if (!previous || node.errors < previous.errors) next.set(key, node);
      }
    }
    states = [...next.values()];
    if (!states.length) return Infinity;
  }
  return Math.min(...states.map(state => state.errors));
}
