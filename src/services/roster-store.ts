import type { RosterRun, Workspace } from "../generated/prisma/client";
import { employed } from "../engine/availability";
import { keyOf } from "../engine/conflicts";
import { horizon } from "../engine/dates";
import { configurationSchema, planningInputSchema, rosterPlanSchema } from "../engine/schemas";
import type { Configuration, PlanningInput, RosterPlan, RosterResult } from "../engine";
import type { RunSummary } from "../lib/contracts";
import { json, readConfiguration, readKnownGuards } from "./config-store";
import type { DbTransaction } from "./config-store";
import { ServiceError } from "./errors";

export const readPlan = (run: RosterRun) => rosterPlanSchema.parse(run.planSnapshot);
export const readSnapshot = (run: RosterRun) => planningInputSchema.parse(run.configSnapshot);
const membership = (id: string, date: string) => keyOf(id, date);

type SummarySource = Pick<RosterRun, "id" | "version" | "status" | "parentRunId" | "publishedAt" | "outcome" | "inputRevision">;
export function summarize(run: SummarySource | null | undefined): RunSummary | null {
  if (!run) return null;
  return { id: run.id, version: run.version, status: run.status, parentRunId: run.parentRunId,
    publishedAt: run.publishedAt?.toISOString() ?? null, outcome: run.outcome, inputRevision: run.inputRevision };
}

export function readRosterMonth(tx: DbTransaction, workspaceId: string, month: string) {
  return tx.rosterMonth.findUnique({ where: { workspaceId_month: { workspaceId, month } }, include: { draft: true, published: true } });
}

export async function planningContext(tx: DbTransaction, workspace: Workspace, month: string, base?: RosterRun | null,
  configuration?: Configuration): Promise<PlanningInput> {
  const config = configuration ?? await readConfiguration(tx, workspace);
  const snapshot = base ? readSnapshot(base) : undefined;
  const historical = snapshot ? snapshot.historical ?? configurationSchema.parse(snapshot) : undefined;
  const maxStreak = Math.max(1, ...[...config.employees, ...(historical?.employees ?? [])].map(person => person.maxConsecutiveWorkDays));
  const window = horizon(month, maxStreak);
  const months = [...new Set(window.allDates.map(date => date.slice(0, 7)))].filter(value => value !== month);
  const [known, adjacent] = await Promise.all([
    readKnownGuards(tx, workspace.id, window.guardStart, window.guardEnd),
    tx.rosterMonth.findMany({ where: { workspaceId: workspace.id, month: { in: months }, publishedRunId: { not: null } },
      include: { published: true } }),
  ]);
  const guards = new Map(known.filter(row => row.date < window.start || row.date >= window.end)
    .map(row => [membership(row.employeeId, row.date), row]));
  for (const neighbor of adjacent) {
    if (!neighbor.published) continue;
    const plan = readPlan(neighbor.published);
    for (const row of plan.entries) {
      if (row.date >= window.guardStart && row.date < window.guardEnd) {
        guards.set(membership(row.employeeId, row.date), {
          employeeId: row.employeeId, date: row.date, plannedStatus: row.plannedStatus, source: "PUBLISHED",
        });
      }
    }
    for (const row of plan.guards) {
      const key = membership(row.employeeId, row.date);
      if (row.source === "PROVISIONAL" && row.date >= window.start && row.date < window.end && !guards.has(key)) guards.set(key, row);
    }
  }
  const currentEmployees = new Map(config.employees.map(person => [person.id, person]));
  const historicalEmployees = new Map((historical?.employees ?? []).map(person => [person.id, person]));
  return { ...config, month, asOfDate: workspace.asOfDate, revision: workspace.revision,
    baseline: base ? readPlan(base) : undefined, historical,
    guards: [...guards.values()].filter(row => {
      const map = historical && row.date < workspace.asOfDate ? historicalEmployees : currentEmployees;
      const person = map.get(row.employeeId);
      return person && employed(person, row.date);
    }),
  };
}

// Adjacent publication may replace a provisional reservation with actual
// context. Recheck the selected month with that context without editing a run.
export function withKnownGuards(plan: RosterPlan, input: PlanningInput): RosterPlan {
  const current = new Map(input.employees.map(person => [person.id, person]));
  const historical = new Map((input.historical?.employees ?? []).map(person => [person.id, person]));
  const maxStreak = Math.max(1, ...[...current.values(), ...historical.values()].map(person => person.maxConsecutiveWorkDays));
  const window = horizon(input.month, maxStreak);
  const guards = new Map(plan.guards.filter(row => {
    const people = input.historical && row.date < input.asOfDate ? historical : current;
    const person = people.get(row.employeeId);
    return person && employed(person, row.date) && row.date >= window.guardStart && row.date < window.guardEnd;
  }).map(row => [membership(row.employeeId, row.date), row]));
  for (const row of input.guards) if (row.source !== "PROVISIONAL") guards.set(membership(row.employeeId, row.date), row);
  return { ...plan, guards: [...guards.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 :
    a.employeeId < b.employeeId ? -1 : a.employeeId > b.employeeId ? 1 : 0) };
}

function verifySnapshot(plan: RosterPlan, input: PlanningInput) {
  const valid = rosterPlanSchema.safeParse(plan);
  const allowed = new Set([...input.employees, ...(input.historical?.employees ?? [])].map(row => row.id));
  const responsibilities = new Set([...input.brandProcesses, ...(input.historical?.brandProcesses ?? [])].map(row => row.id));
  const allocationIds = new Set([...input.allocations, ...(input.historical?.allocations ?? []),
    ...(input.baseline?.entries.flatMap(row => row.assignments) ?? []).map(row => ({ id: row.allocationId }))].map(row => row.id));
  const month = input.month;
  const unique = <T>(items: T[], key: (item: T) => string) => items.length === new Set(items.map(key)).size;
  if (!valid.success || plan.month !== month ||
      !unique(plan.entries, row => membership(row.employeeId, row.date)) ||
      !unique(plan.guards, row => membership(row.employeeId, row.date)) ||
      !unique(plan.releases, row => keyOf(row.employeeId, row.date, row.brandProcessId)) ||
      plan.entries.some(row => !allowed.has(row.employeeId) || !row.date.startsWith(month + "-") ||
        !unique(row.assignments, item => item.brandProcessId) ||
        row.assignments.some(item => !responsibilities.has(item.brandProcessId) || !allocationIds.has(item.allocationId))) ||
      plan.guards.some(row => !allowed.has(row.employeeId) || row.date.startsWith(month + "-")) ||
      plan.releases.some(row => !allowed.has(row.employeeId) || !responsibilities.has(row.brandProcessId) || !row.date.startsWith(month + "-"))) {
    throw new ServiceError("VALIDATION_FAILED", "The roster contains duplicate records, invalid references or out-of-scope dates.");
  }
}

export async function storeDraft(tx: DbTransaction, workspace: Workspace, input: PlanningInput, plan: RosterPlan,
  parent: RosterRun | null, outcome: Exclude<RosterResult["outcome"], "INVALID_INPUT">) {
  if (await tx.rosterRun.count({ where: { workspaceId: workspace.id } }) >= 256) {
    throw new ServiceError("RATE_LIMITED", "This demo has reached 256 saved roster versions. Reset the demo to start a fresh workspace.");
  }
  verifySnapshot(plan, input);
  const { month, asOfDate } = input;
  const workspaceId = workspace.id;
  const monthRow = await tx.rosterMonth.upsert({ where: { workspaceId_month: { workspaceId, month } },
    create: { workspaceId, month }, update: {} });
  const snapshot = { ...input };
  delete snapshot.baseline;
  const run = await tx.rosterRun.create({ data: {
    workspaceId, month, version: monthRow.nextVersion, parentRunId: parent?.id,
    inputRevision: workspace.revision, asOfDate, solverVersion: "1", outcome,
    configSnapshot: json(snapshot), planSnapshot: json(plan),
  } });
  await tx.rosterMonth.update({ where: { workspaceId_month: { workspaceId, month } },
    data: { draftRunId: run.id, nextVersion: { increment: 1 } } });
  return run;
}
