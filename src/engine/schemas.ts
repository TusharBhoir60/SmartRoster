import { z } from "zod";
import { isDate, isMonth } from "./dates";

const id = z.string().min(1).max(128);
const date = z.string().refine(isDate, "Use a valid ISO business date");
const month = z.string().refine(isMonth, "Use a valid ISO planning month");
const int = (min: number, max = Number.MAX_SAFE_INTEGER) => z.number().int().min(min).max(max);
const list = <T extends z.ZodType>(item: T, limit: number) => z.array(item).max(limit);
const range = { validFrom: date, validTo: date.nullish() };
const weekday = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6), z.literal(7)]);
const weekdays = list(weekday, 7);
const mode = z.enum(["ALL_DAYS", "EXCEPT_HOLIDAYS", "EXCEPT_SUNDAYS_HOLIDAYS"]);
const weekdayMinimums = z.partialRecord(z.enum(["1", "2", "3", "4", "5", "6", "7"]), int(0));
const status = z.enum(["WORKING", "WEEKLY_OFF", "NON_WORKING"]);
const allocationType = z.enum(["PRIMARY", "BACKUP"]);
const label = z.string().min(1).max(240);

export const employeeSchema = z.object({
  id, name: label, podId: id, employmentFrom: date, employmentTo: date.nullish(),
  dailyCapacity: int(1, 100), weeklyOffCount: int(0, 7), fixedOffWeekdays: weekdays,
  preferredOffWeekdays: weekdays, maxConsecutiveWorkDays: int(1, 14), holidaysOff: z.boolean(),
});
export const brandSchema = z.object({
  id, name: label, ...range, mode, minimum: int(0), openWeekdays: weekdays.optional(),
  weekdayMinimums: weekdayMinimums.optional(),
});
export const allocationSchema = z.object({
  id, employeeId: id, brandProcessId: id, type: allocationType, cost: int(1, 100), ...range,
  exclusiveStartMinute: int(0, 1439).nullish(), exclusiveEndMinute: int(1, 1440).nullish(),
  incompatibilityGroup: id.nullish(),
});
export const overrideKeySchema = z.object({ brandId: id, brandProcessId: id.nullish(), date });
export const overrideSchema = overrideKeySchema.extend({ isOpen: z.boolean().optional(), minimum: int(0).optional() });
export const holidaySchema = z.object({ date, label });
export const availabilitySchema = z.object({
  id, employeeId: id, startDate: date, endDateExclusive: date,
  type: z.enum(["LEAVE", "COMP_OFF", "EMPLOYEE_HOLIDAY", "UNAVAILABLE"]),
  active: z.boolean(), note: z.string().max(1000).optional(),
});
export const guardSchema = z.object({
  employeeId: id, date, plannedStatus: status, source: z.enum(["KNOWN", "PUBLISHED", "PROVISIONAL"]),
});
export const assignmentSchema = z.object({
  brandProcessId: id, allocationId: id, source: allocationType, cost: int(1, 100), locked: z.boolean().optional(),
});
export const releaseSchema = z.object({
  employeeId: id, date, brandProcessId: id, reason: z.string().trim().min(1).max(1000),
});
export const entrySchema = z.object({
  employeeId: id, date, plannedStatus: status, locked: z.boolean().optional(),
  assignments: list(assignmentSchema, 200),
});
export const rosterPlanSchema = z.object({
  month, entries: list(entrySchema, 16_000), guards: list(guardSchema, 15_000), releases: list(releaseSchema, 16_000),
});
export const configurationSchema = z.object({
  employees: list(employeeSchema, 500),
  pods: list(z.object({ id, name: label, leadEmployeeId: id.nullish(), active: z.boolean().optional() }), 500),
  brands: list(brandSchema, 500),
  processes: list(z.object({ id, name: label, active: z.boolean().optional() }), 200),
  brandProcesses: list(z.object({ id, brandId: id, processId: id, ...range }), 1500),
  rules: list(z.object({
    id, brandProcessId: id, ...range, mode: mode.nullish(), openWeekdays: weekdays.nullish(),
    minimum: int(0).nullish(), weekdayMinimums: weekdayMinimums.nullish(),
  }), 3000),
  overrides: list(overrideSchema, 10_000),
  holidays: list(holidaySchema, 2000),
  availability: list(availabilitySchema, 10_000),
  allocations: list(allocationSchema, 10_000),
  incompatibleGroups: list(z.tuple([id, id]), 1000),
});
export const planningInputSchema = configurationSchema.extend({
  month, asOfDate: date, revision: int(0).optional(),
  guards: list(guardSchema, 15_000),
  budget: z.object({
    maxDepth: int(0, 2).optional(), maxPerConflict: int(0, 100).optional(), maxStates: int(0, 5000).optional(),
  }).optional(),
  baseline: rosterPlanSchema.optional(),
  historical: configurationSchema.optional(),
});

export const backupSelectionSchema = z.object({ employeeId: id, brandProcessId: id, date });
export const proposedChangeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("AVAILABILITY"), event: availabilitySchema, acknowledgeLocks: z.boolean().optional() }),
  z.object({ type: z.literal("COVERAGE_OVERRIDE"), override: overrideSchema, original: overrideKeySchema.optional(), createOnly: z.boolean().optional() }),
  z.object({ type: z.literal("HOLIDAY"), holiday: holidaySchema, originalDate: date.optional() }),
  z.object({ type: z.literal("ALLOCATION"), allocation: allocationSchema, acknowledgeLocks: z.boolean().optional() }),
  z.object({ type: z.literal("OFF_SWAP"), employeeId: id, from: date, to: date }),
  z.object({ type: z.literal("ASSIGN_BACKUP"), selection: backupSelectionSchema }),
  z.object({ type: z.literal("REMOVE_ASSIGNMENT"), employeeId: id, date, brandProcessId: id, reason: z.string().trim().min(1).max(1000).optional() }),
]);
