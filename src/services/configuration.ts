import { randomUUID } from "node:crypto";
import type { PrismaClient, Workspace } from "../generated/prisma/client";
import { prepareInput } from "../engine";
import { employed } from "../engine/availability";
import { employeeSchema } from "../engine/schemas";
import { masterSchema } from "../lib/contracts";
import type { MasterChange, WorkspaceConfig } from "../lib/contracts";
import { json, optionalJson, overrideScope, readConfiguration, readKnownGuards, rethrowRecordCollision, storeHoliday, storeOverride } from "./config-store";
import type { DbTransaction } from "./config-store";
import { invalid, notFound, ServiceError } from "./errors";
import { readWorkspace, writeWorkspace } from "./workspace";

export function getConfiguration(db: PrismaClient, token: string | undefined): Promise<WorkspaceConfig> {
  return readWorkspace(db, token, async (tx, workspace) => ({
    revision: workspace.revision, asOfDate: workspace.asOfDate,
    config: await readConfiguration(tx, workspace), knownGuards: await readKnownGuards(tx, workspace.id),
  }));
}

function checkUpdated(count: number) {
  if (count !== 1) notFound();
}

export async function assertConfiguration(tx: DbTransaction, workspace: Workspace) {
  const config = await readConfiguration(tx, workspace);
  const context = prepareInput({ ...config, month: workspace.asOfDate.slice(0, 7), asOfDate: workspace.asOfDate, guards: [] });
  if (!context.ok) throw new ServiceError("VALIDATION_FAILED", "The configuration conflicts with SmartRoster rules.", context.conflicts);
  const employees = new Map(config.employees.map(person => [person.id, person]));
  const pods = new Map(config.pods.map(pod => [pod.id, pod]));
  if (config.employees.some(person => employed(person, workspace.asOfDate) && pods.get(person.podId)?.active === false)) {
    invalid("Move active employees to another pod before deactivating their pod.");
  }
  for (const pod of config.pods) {
    if (!pod.leadEmployeeId) continue;
    const lead = employees.get(pod.leadEmployeeId);
    if (!lead || !employed(lead, workspace.asOfDate) || lead.podId !== pod.id || pod.active === false) {
      invalid("A pod lead must be an active member of that pod. Update the lead first.");
    }
  }
  return config;
}

async function saveRecord(tx: DbTransaction, workspace: Workspace, change: MasterChange) {
  const workspaceId = workspace.id;
  const recordId = "id" in change ? change.id : undefined;
  const where = { workspaceId, id: recordId };
  const id = recordId ?? randomUUID();
  switch (change.kind) {
    case "employee": {
      const data = { ...change.record, employmentTo: change.record.employmentTo ?? null };
      if (recordId) checkUpdated((await tx.employee.updateMany({ where, data })).count);
      else await tx.employee.create({ data: { ...data, workspaceId, id, code: id } });
      break;
    }
    case "pod": {
      const data = { ...change.record, leadEmployeeId: change.record.leadEmployeeId ?? null };
      if (recordId) checkUpdated((await tx.pod.updateMany({ where, data })).count);
      else await tx.pod.create({ data: { ...data, workspaceId, id } });
      break;
    }
    case "brand": {
      const data = { ...change.record, validTo: change.record.validTo ?? null, openWeekdays: optionalJson(change.record.openWeekdays),
        weekdayMinimums: optionalJson(change.record.weekdayMinimums) };
      if (recordId) checkUpdated((await tx.brand.updateMany({ where, data })).count);
      else await tx.brand.create({ data: { ...data, workspaceId, id, code: id } });
      break;
    }
    case "process":
      if (recordId) checkUpdated((await tx.process.updateMany({ where, data: change.record })).count);
      else await tx.process.create({ data: { ...change.record, workspaceId, id, code: id } });
      break;
    case "responsibility": {
      const data = { ...change.record, validTo: change.record.validTo ?? null };
      if (recordId) {
        const existing = await tx.brandProcess.findUnique({ where: { workspaceId_id: { workspaceId, id: recordId } } });
        if (!existing) notFound();
        if (existing.brandId !== data.brandId || existing.processId !== data.processId) {
          invalid("Brand and process cannot be changed on an existing responsibility. Set an end date and add a new one instead.");
        }
        await tx.brandProcess.update({
          where: { workspaceId_id: { workspaceId, id: recordId } },
          data: { validFrom: data.validFrom, validTo: data.validTo },
        });
      } else await tx.brandProcess.create({ data: { ...data, workspaceId, id } });
      break;
    }
    case "rule": {
      const data = { ...change.record, validTo: change.record.validTo ?? null, mode: change.record.mode ?? null,
        minimum: change.record.minimum ?? null, openWeekdays: optionalJson(change.record.openWeekdays),
        weekdayMinimums: optionalJson(change.record.weekdayMinimums) };
      if (recordId) checkUpdated((await tx.coverageRule.updateMany({ where, data })).count);
      else await tx.coverageRule.create({ data: { ...data, workspaceId, id } });
      break;
    }
    case "allocation": {
      const data = { ...change.record, validTo: change.record.validTo ?? null, exclusiveStartMinute: change.record.exclusiveStartMinute ?? null,
        exclusiveEndMinute: change.record.exclusiveEndMinute ?? null, incompatibilityGroup: change.record.incompatibilityGroup ?? null };
      if (recordId) checkUpdated((await tx.allocation.updateMany({ where, data })).count);
      else await tx.allocation.create({ data: { ...data, workspaceId, id } });
      break;
    }
    case "availability": {
      const data = { ...change.record, note: change.record.note ?? null };
      if (recordId) checkUpdated((await tx.availability.updateMany({ where, data })).count);
      else await tx.availability.create({ data: { ...data, workspaceId, id } });
      break;
    }
    case "override":
      if (change.remove) {
        const key = change.original ?? change.record;
        checkUpdated((await tx.coverageOverride.deleteMany({
          where: { workspaceId, scopeKey: overrideScope(key), date: key.date, brandId: key.brandId },
        })).count);
      } else await storeOverride(tx, workspaceId, change.record, change.original, true);
      break;
    case "holiday":
      if (change.remove) checkUpdated((await tx.holiday.deleteMany({ where: { workspaceId, date: change.originalDate ?? change.record.date } })).count);
      else await storeHoliday(tx, workspaceId, change.record, change.originalDate);
      break;
    case "groups":
      await tx.workspace.update({ where: { id: workspaceId }, data: { incompatibleGroups: json(change.record) } });
      workspace.incompatibleGroups = change.record;
      break;
    case "guard": {
      const { employeeId, date } = change.record;
      const person = await tx.employee.findUnique({ where: { workspaceId_id: { workspaceId, id: employeeId } } });
      if (!person) return notFound();
      if (!employed(employeeSchema.parse(person), date)) invalid("Known context must be within the employee's effective employment dates.");
      if (change.original) checkUpdated((await tx.guardStatus.updateMany({
        where: { workspaceId, ...change.original }, data: change.record,
      })).count);
      else await tx.guardStatus.create({ data: { workspaceId, ...change.record } });
      break;
    }
  }
  return "id" in change || ["employee", "pod", "brand", "process", "responsibility", "rule", "allocation", "availability"].includes(change.kind) ? id : undefined;
}

export function updateConfiguration(db: PrismaClient, token: string | undefined, revision: number, change: unknown) {
  const parsed = masterSchema.safeParse(change);
  if (!parsed.success) return invalid(parsed.error.issues[0].message);
  return writeWorkspace(db, token, revision, async (tx, workspace) => {
    const id = await saveRecord(tx, workspace, parsed.data);
    await assertConfiguration(tx, workspace);
    return { revision: workspace.revision, id };
  }).catch(rethrowRecordCollision);
}
