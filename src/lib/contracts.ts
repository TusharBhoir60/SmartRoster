import { z } from "zod";
import { isDate, isMonth } from "../engine/dates";
import { availabilitySchema, configurationSchema, overrideKeySchema, overrideSchema, proposedChangeSchema } from "../engine/schemas";
import type { BackupSelection, Configuration, Conflict, Guard, RosterOutcome, RosterPlan, ValidationReport } from "../engine";

export const id = z.string().min(1).max(128);
export const date = z.string().refine(isDate, "Use a valid business date.");
export const month = z.string().refine(isMonth, "Use a valid planning month.");
export const revision = z.number().int().min(0).max(2_147_483_646);
export const runId = z.uuid().nullable();
export const rosterBaseSchema = z.object({ month, revision, baseRunId: runId });

const shape = configurationSchema.shape;

type RecordCheck<T> = { test: (data: T) => boolean; message: string; path: [string, ...string[]] };

function editableRecord<T extends z.ZodRawShape>(
  schema: z.ZodObject<T>,
  ...checks: RecordCheck<z.infer<z.ZodObject<T>>>[]
) {
  return schema
    .extend({ id: id.optional() })
    .strict()
    .superRefine((data, ctx) => {
      const stripped = data as unknown as z.infer<z.ZodObject<T>>;
      for (const check of checks) {
        if (!check.test(stripped)) {
          ctx.addIssue({ code: "custom", message: check.message, path: check.path });
        }
      }
    })
    .transform(data => {
      const copy = { ...data } as Record<string, unknown>;
      delete copy.id;
      return copy as z.infer<z.ZodObject<T>>;
    });
}

const employeeRecord = editableRecord(shape.employees.element.omit({ id: true }), {
  test: data => !data.employmentTo || data.employmentFrom < data.employmentTo,
  message: "Employment end date must be after the start date.",
  path: ["employmentTo"],
});
const podRecord = editableRecord(shape.pods.element.omit({ id: true }));
const brandRecord = editableRecord(shape.brands.element.omit({ id: true }), {
  test: data => !data.validTo || data.validFrom < data.validTo,
  message: "Brand end date must be after the start date.",
  path: ["validTo"],
});
const processRecord = editableRecord(shape.processes.element.omit({ id: true }));
const responsibilityRecord = editableRecord(shape.brandProcesses.element.omit({ id: true }), {
  test: data => !data.validTo || data.validFrom < data.validTo,
  message: "Brand process end date must be after the start date.",
  path: ["validTo"],
});
const ruleRecord = editableRecord(shape.rules.element.omit({ id: true }), {
  test: data => !data.validTo || data.validFrom < data.validTo,
  message: "Rule end date must be after the start date.",
  path: ["validTo"],
});
const allocationRecord = editableRecord(
  shape.allocations.element.omit({ id: true }),
  {
    test: data => !data.validTo || data.validFrom < data.validTo,
    message: "Allocation end date must be after the start date.",
    path: ["validTo"],
  },
  {
    test: data => (data.exclusiveStartMinute == null) === (data.exclusiveEndMinute == null),
    message: "Provide both exclusive start and end times, or leave both blank.",
    path: ["exclusiveEndMinute"],
  },
  {
    test: data => data.exclusiveStartMinute == null || data.exclusiveEndMinute == null || data.exclusiveStartMinute < data.exclusiveEndMinute,
    message: "Exclusive shift end time must be after the start time.",
    path: ["exclusiveEndMinute"],
  },
);
const availabilityRecord = editableRecord(availabilitySchema.omit({ id: true }), {
  test: data => data.startDate < data.endDateExclusive,
  message: "Availability end date must be after the start date.",
  path: ["endDateExclusive"],
});

export const masterSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("employee"), id: id.optional(), record: employeeRecord }).strict(),
  z.object({ kind: z.literal("pod"), id: id.optional(), record: podRecord }).strict(),
  z.object({ kind: z.literal("brand"), id: id.optional(), record: brandRecord }).strict(),
  z.object({ kind: z.literal("process"), id: id.optional(), record: processRecord }).strict(),
  z.object({ kind: z.literal("responsibility"), id: id.optional(), record: responsibilityRecord }).strict(),
  z.object({ kind: z.literal("rule"), id: id.optional(), record: ruleRecord }).strict(),
  z.object({ kind: z.literal("allocation"), id: id.optional(), record: allocationRecord }).strict(),
  z.object({ kind: z.literal("availability"), id: id.optional(), record: availabilityRecord }).strict(),
  z.object({ kind: z.literal("override"), record: overrideSchema.strict(), original: overrideKeySchema.optional(), remove: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("holiday"), record: shape.holidays.element.strict(), originalDate: date.optional(), remove: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("groups"), record: shape.incompatibleGroups }).strict(),
  z.object({
    kind: z.literal("guard"),
    original: z.object({ employeeId: id, date }).strict().optional(),
    record: z.object({ employeeId: id, date, plannedStatus: z.enum(["WORKING", "WEEKLY_OFF", "NON_WORKING"]) }).strict(),
  }).strict(),
]);

export const selectionSchema = z.object({ employeeId: id, brandProcessId: id, date }).strict();
export const changeSchema = z.union([
  proposedChangeSchema,
  z.object({ type: z.literal("UNLOCK"), employeeId: id, date, brandProcessId: id.optional() }).strict(),
]);
export type MasterChange = z.infer<typeof masterSchema>;
export type RosterBase = z.infer<typeof rosterBaseSchema>;
export type Change = z.infer<typeof changeSchema>;

export type RosterMode = "draft" | "live" | "published";
export const modeSchema = z.enum(["draft", "live", "published"]);

export interface WorkspaceConfig {
  revision: number;
  asOfDate: string;
  config: Configuration;
  knownGuards: Guard[];
}
export interface RunSummary {
  id: string;
  version: number;
  status: "DRAFT" | "PUBLISHED";
  parentRunId: string | null;
  inputRevision: number;
  publishedAt: string | null;
  outcome: Exclude<RosterOutcome, "INVALID_INPUT">;
}
export interface RosterView {
  revision: number;
  month: string;
  asOfDate: string;
  mode: RosterMode;
  baseRunId: string | null;
  draft: RunSummary | null;
  published: RunSummary | null;
  publishedVersions: RunSummary[];
  selected: RunSummary | null;
  canPublish: boolean;
  config: Configuration;
  historical?: Configuration;
  plan: RosterPlan | null;
  report: ValidationReport | null;
  diagnostics: Conflict[];
}
export interface BackupReview {
  accepted: boolean;
  metrics: ValidationReport["metrics"];
  conflicts: Conflict[];
}
export interface ChangePreview {
  search?: import("../engine/types").RecommendationSearch;
  binding: RosterBase;
  safeToResolve: boolean;
  requiresLockAcknowledgement: boolean;
  baselineMetrics: ValidationReport["metrics"];
  candidateMetrics: ValidationReport["metrics"];
  affectedResponsibilities: {
    date: string; brandProcessId: string; brandId?: string; processId?: string; employeeIds: string[];
    before?: { required: number; actual: number; deficit: number; isOpen: boolean };
    after?: { required: number; actual: number; deficit: number; isOpen: boolean };
  }[];
  newConflicts: Conflict[];
  resolvedConflicts: Conflict[];
  persistentConflicts: { before: Conflict; after: Conflict; change: "UNCHANGED" | "WORSENED" | "IMPROVED" }[];
  backups: import("../engine/types").BackupRecommendations[];
  suggestedSelections: BackupSelection[];
  selectionReview: BackupReview;
}
