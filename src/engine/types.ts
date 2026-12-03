import type { infer as Infer } from "zod";
import type { BusinessDate } from "./dates";
import type {
  allocationSchema, assignmentSchema, availabilitySchema, brandSchema, configurationSchema, employeeSchema,
  entrySchema, guardSchema, overrideSchema, planningInputSchema, releaseSchema, rosterPlanSchema,
} from "./schemas";

export type PlanningInput = Infer<typeof planningInputSchema>;
export type Configuration = Infer<typeof configurationSchema>;
export type Employee = Infer<typeof employeeSchema>;
export type Brand = Infer<typeof brandSchema>;
export type BrandProcess = Configuration["brandProcesses"][number];
export type Allocation = Infer<typeof allocationSchema>;
export type Availability = Infer<typeof availabilitySchema>;
export type CoverageOverride = Infer<typeof overrideSchema>;
export type CoverageOverrideKey = Pick<CoverageOverride, "brandId" | "brandProcessId" | "date">;
export type Holiday = Configuration["holidays"][number];
export type RosterPlan = Infer<typeof rosterPlanSchema>;
export type RosterEntry = Infer<typeof entrySchema>;
export type PlannedStatus = RosterEntry["plannedStatus"];
export type Guard = Infer<typeof guardSchema>;
export type Assignment = Infer<typeof assignmentSchema>;
export type PrimaryRelease = Infer<typeof releaseSchema>;

export interface Demand {
  date: BusinessDate;
  brandId: string;
  processId: string;
  brandProcessId: string;
  isOpen: boolean;
  required: number;
}
export interface Coverage extends Demand {
  employees: string[];
  actual: number;
  deficit: number;
}
export type CoverageGap = Pick<Demand, "date" | "brandProcessId">;
export interface Proof {
  kind: "DAILY_AUTHORIZED_BOUND" | "WEEKLY_OFF_BOUND";
  brandProcessId: string;
  date?: BusinessDate;
  weekStart?: BusinessDate;
  required: number;
  bound: number;
  deficit: number;
  eligibleEmployeeIds: string[];
  assumptions: string[];
}
export type ConflictCode =
  | "COVERAGE_GAP" | "STRUCTURAL_INFEASIBILITY" | "PRIMARY_ONLY_SHORTAGE"
  | "PRIMARY_ASSIGNMENT_MISSING" | "PRIMARY_ASSIGNMENT_BLOCKED"
  | "CAPACITY_OVERLOAD" | "AVAILABILITY_CLASH" | "SHIFT_OVERLAP" | "WEEKLY_OFF_VIOLATION"
  | "CONSECUTIVE_WORK_LIMIT" | "UNAUTHORIZED_ASSIGNMENT" | "CLOSED_PROCESS_ASSIGNMENT"
  | "DUPLICATE_ASSIGNMENT" | "DUPLICATE_ROSTER_ENTRY" | "MISSING_ROSTER_ENTRY" | "ORPHAN_REFERENCE"
  | "LOCK_VIOLATION" | "INVALID_CONFIGURATION" | "BOUNDARY_CONTEXT_MISSING" | "BOUNDARY_PROVISIONAL"
  | "PREFERENCE_VIOLATION" | "SEARCH_BUDGET_EXHAUSTED" | "INVALID_PRIMARY_RELEASE" | "NO_DEMAND" | "EMPTY_ROSTER_SCOPE";
export interface Conflict {
  key: string;
  code: ConflictCode;
  severity: "ERROR" | "WARNING";
  date?: BusinessDate;
  weekStart?: BusinessDate;
  employeeId?: string;
  brandId?: string;
  brandProcessId?: string;
  processId?: string;
  required?: number;
  actual?: number;
  deficit?: number;
  relatedIds?: string[];
  reasonCode?: string;
  message: string;
  suggestedActions: string[];
  proof?: Proof;
}
export interface CoverageMetrics {
  requiredHeadcount: number;
  fulfilledHeadcount: number;
  requiredProcessDays: number;
  fullyCoveredProcessDays: number;
  uncoveredProcessDays: number;
  completelyUncoveredProcessDays: number;
  missingHeadcount: number;
  headcountFulfillment: number | null;
  processDayFulfillment: number | null;
}
export interface ValidationReport {
  publishable: boolean;
  boundaryComplete: boolean;
  conflicts: Conflict[];
  coverage: Coverage[];
  metrics: CoverageMetrics;
}
export interface FeasibilityReport {
  proofs: Proof[];
  conflicts: Conflict[];
}
export type RosterOutcome = "INVALID_INPUT" | "PROVEN_INFEASIBLE" | "INCOMPLETE_CONTEXT" | "FEASIBLE" | "UNRESOLVED";
export interface SearchDiagnostics {
  candidateChecks: number;
  repairStates: number;
  budgetHit: boolean;
}
export interface RosterResult extends FeasibilityReport {
  outcome: RosterOutcome;
  plan: RosterPlan | null;
  validation: ValidationReport;
  diagnostics: SearchDiagnostics;
}
export interface BackupCandidate {
  employeeId: string;
  allocationId: string;
  remainingCapacity: number;
  reasons: string[];
}
export type ProposedChange =
  | { type: "AVAILABILITY"; event: Availability; acknowledgeLocks?: boolean }
  | { type: "COVERAGE_OVERRIDE"; override: CoverageOverride; original?: CoverageOverrideKey; createOnly?: boolean }
  | { type: "HOLIDAY"; holiday: Holiday; originalDate?: BusinessDate }
  | { type: "ALLOCATION"; allocation: Allocation; acknowledgeLocks?: boolean }
  | { type: "OFF_SWAP"; employeeId: string; from: BusinessDate; to: BusinessDate }
  | { type: "ASSIGN_BACKUP"; selection: BackupSelection }
  | { type: "REMOVE_ASSIGNMENT"; employeeId: string; date: BusinessDate; brandProcessId: string; reason?: string };
export interface BackupSelection extends CoverageGap { employeeId: string }

export interface BackupRecommendations {
  gap: CoverageGap;
  candidates: BackupCandidate[];
  blocked: { reason: string; count: number }[];
}

export type BackupApplication =
  | { ok: true; plan: RosterPlan; validation: ValidationReport; applied: BackupSelection[] }
  | { ok: false; plan: RosterPlan | null; validation: ValidationReport; errors: Conflict[] };

export interface ImpactDiff {
  newConflicts: Conflict[];
  resolvedConflicts: Conflict[];
  persistentConflicts: { before: Conflict; after: Conflict; change: "UNCHANGED" | "WORSENED" | "IMPROVED" }[];
}
export interface RecommendationSearch {
  used: number;
  limit: number;
  limited: boolean;
}
export interface ImpactReport extends ImpactDiff {
  search: RecommendationSearch;
  baseline: ValidationReport;
  candidate: ValidationReport;
  candidateInput: PlanningInput;
  candidatePlan: RosterPlan;
  affectedResponsibilities: (CoverageGap & {
    brandId?: string; processId?: string; before?: Coverage; after?: Coverage; employeeIds: string[];
  })[];
  affectedEmployees: string[];
  affectedDates: string[];
  backups: BackupRecommendations[];
  proposedResolution: { plan: RosterPlan; validation: ValidationReport; selections: BackupSelection[] };
  expectedRevision?: number;
  requiresLockAcknowledgement: boolean;
}
export type ImpactResult = { ok: true; impact: ImpactReport } |
  { ok: false; errors: Conflict[]; baseline?: ValidationReport };
