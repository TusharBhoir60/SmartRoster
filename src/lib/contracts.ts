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
export const masterSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("employee"), id: id.optional(), record: shape.employees.element.omit({ id: true }) }),
  z.object({ kind: z.literal("pod"), id: id.optional(), record: shape.pods.element.omit({ id: true }) }),
  z.object({ kind: z.literal("brand"), id: id.optional(), record: shape.brands.element.omit({ id: true }) }),
  z.object({ kind: z.literal("process"), id: id.optional(), record: shape.processes.element.omit({ id: true }) }),
  z.object({ kind: z.literal("responsibility"), id: id.optional(), record: shape.brandProcesses.element.omit({ id: true }) }),
  z.object({ kind: z.literal("rule"), id: id.optional(), record: shape.rules.element.omit({ id: true }) }),
  z.object({ kind: z.literal("allocation"), id: id.optional(), record: shape.allocations.element.omit({ id: true }) }),
  z.object({ kind: z.literal("availability"), id: id.optional(), record: availabilitySchema.omit({ id: true }) }),
  z.object({ kind: z.literal("override"), record: overrideSchema, original: overrideKeySchema.optional(), remove: z.boolean().optional() }),
  z.object({ kind: z.literal("holiday"), record: shape.holidays.element, originalDate: date.optional(), remove: z.boolean().optional() }),
  z.object({ kind: z.literal("groups"), record: shape.incompatibleGroups }),
  z.object({ kind: z.literal("guard"), original: z.object({ employeeId: id, date }).optional(), record: z.object({ employeeId: id, date, plannedStatus: z.enum(["WORKING", "WEEKLY_OFF", "NON_WORKING"]) }) }),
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
