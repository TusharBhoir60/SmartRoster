import { Prisma } from "../generated/prisma/client";
import type { Workspace } from "../generated/prisma/client";
import type { Configuration, CoverageOverride, Guard, PlanningInput } from "../engine";
import { configurationSchema } from "../engine/schemas";

export type DbTransaction = Prisma.TransactionClient;

export function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export const optionalJson = (value: unknown) => value == null ? Prisma.DbNull : json(value);
export const overrideScope = (value: CoverageOverride) => value.brandProcessId ? "process:" + value.brandProcessId : "brand:" + value.brandId;

export async function seedConfiguration(tx: DbTransaction, workspaceId: string, seed: PlanningInput) {
  await tx.pod.createMany({ data: seed.pods.map(row => ({ ...row, workspaceId, leadEmployeeId: null })) });
  await tx.employee.createMany({ data: seed.employees.map(row => ({ ...row, workspaceId, code: row.id })) });
  for (const pod of seed.pods) {
    if (pod.leadEmployeeId) await tx.pod.update({
      where: { workspaceId_id: { workspaceId, id: pod.id } }, data: { leadEmployeeId: pod.leadEmployeeId },
    });
  }
  await tx.brand.createMany({ data: seed.brands.map(row => ({ ...row, workspaceId, code: row.id,
    openWeekdays: optionalJson(row.openWeekdays), weekdayMinimums: optionalJson(row.weekdayMinimums) })) });
  await tx.process.createMany({ data: seed.processes.map(row => ({ ...row, workspaceId, code: row.id })) });
  await tx.brandProcess.createMany({ data: seed.brandProcesses.map(row => ({ ...row, workspaceId })) });
  await tx.coverageRule.createMany({ data: seed.rules.map(row => ({ ...row, workspaceId,
    openWeekdays: optionalJson(row.openWeekdays), weekdayMinimums: optionalJson(row.weekdayMinimums) })) });
  await tx.coverageOverride.createMany({ data: seed.overrides.map(row => ({ ...row, workspaceId, scopeKey: overrideScope(row) })) });
  await tx.holiday.createMany({ data: seed.holidays.map(row => ({ ...row, workspaceId })) });
  await tx.allocation.createMany({ data: seed.allocations.map(row => ({ ...row, workspaceId })) });
  await tx.availability.createMany({ data: seed.availability.map(row => ({ ...row, workspaceId })) });
  await tx.guardStatus.createMany({ data: seed.guards.filter(row => row.source === "KNOWN").map(
    ({ employeeId, date, plannedStatus }) => ({ workspaceId, employeeId, date, plannedStatus })) });
}

function withoutNulls<T extends object>(rows: T[]) {
  return rows.map(row => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null)));
}

export async function readConfiguration(tx: DbTransaction, workspace: Workspace): Promise<Configuration> {
  const where = { workspaceId: workspace.id };
  const orderBy = { id: "asc" } as const;
  const [employees, pods, brands, processes, brandProcesses, rules, overrides, holidays, allocations, availability] = await Promise.all([
    tx.employee.findMany({ where, orderBy }), tx.pod.findMany({ where, orderBy }), tx.brand.findMany({ where, orderBy }),
    tx.process.findMany({ where, orderBy }), tx.brandProcess.findMany({ where, orderBy }), tx.coverageRule.findMany({ where, orderBy }),
    tx.coverageOverride.findMany({ where, orderBy: [{ date: "asc" }, { scopeKey: "asc" }] }),
    tx.holiday.findMany({ where, orderBy: { date: "asc" } }), tx.allocation.findMany({ where, orderBy }),
    tx.availability.findMany({ where, orderBy }),
  ]);
  return configurationSchema.parse({
    employees: withoutNulls(employees), pods: withoutNulls(pods), brands: withoutNulls(brands), processes,
    brandProcesses: withoutNulls(brandProcesses), rules: withoutNulls(rules), overrides: withoutNulls(overrides),
    holidays, allocations: withoutNulls(allocations), availability: withoutNulls(availability),
    incompatibleGroups: workspace.incompatibleGroups,
  });
}

export async function readKnownGuards(tx: DbTransaction, workspaceId: string, start?: string, end?: string): Promise<Guard[]> {
  const rows = await tx.guardStatus.findMany({
    where: { workspaceId, date: { gte: start, lt: end } }, orderBy: [{ date: "asc" }, { employeeId: "asc" }],
    select: { employeeId: true, date: true, plannedStatus: true },
  });
  return rows.map(row => ({ ...row, source: "KNOWN" }));
}

export async function storeOverride(tx: DbTransaction, workspaceId: string, override: CoverageOverride) {
  const scopeKey = overrideScope(override);
  const fields = { brandId: override.brandId, brandProcessId: override.brandProcessId ?? null,
    isOpen: override.isOpen ?? null, minimum: override.minimum ?? null };
  await tx.coverageOverride.upsert({ where: { workspaceId_scopeKey_date: { workspaceId, scopeKey, date: override.date } },
    create: { ...fields, workspaceId, scopeKey, date: override.date }, update: fields });
}
