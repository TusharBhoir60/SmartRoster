-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "CalendarMode" AS ENUM ('ALL_DAYS', 'EXCEPT_HOLIDAYS', 'EXCEPT_SUNDAYS_HOLIDAYS');

-- CreateEnum
CREATE TYPE "AllocationType" AS ENUM ('PRIMARY', 'BACKUP');

-- CreateEnum
CREATE TYPE "AvailabilityType" AS ENUM ('LEAVE', 'COMP_OFF', 'EMPLOYEE_HOLIDAY', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "PlannedStatus" AS ENUM ('WORKING', 'WEEKLY_OFF', 'NON_WORKING');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "RunOutcome" AS ENUM ('FEASIBLE', 'PROVEN_INFEASIBLE', 'INCOMPLETE_CONTEXT', 'UNRESOLVED');

-- CreateTable
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "asOfDate" TEXT NOT NULL,
    "incompatibleGroups" JSONB NOT NULL DEFAULT '[]',
    "generationBucket" INTEGER NOT NULL DEFAULT 0,
    "generationCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoQuota" (
    "bucket" INTEGER NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "DemoQuota_pkey" PRIMARY KEY ("bucket")
);

-- CreateTable
CREATE TABLE "Pod" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "leadEmployeeId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pod_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "podId" TEXT NOT NULL,
    "employmentFrom" TEXT NOT NULL,
    "employmentTo" TEXT,
    "dailyCapacity" INTEGER NOT NULL,
    "weeklyOffCount" INTEGER NOT NULL,
    "fixedOffWeekdays" INTEGER[],
    "preferredOffWeekdays" INTEGER[],
    "maxConsecutiveWorkDays" INTEGER NOT NULL,
    "holidaysOff" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "Brand" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "validFrom" TEXT NOT NULL,
    "validTo" TEXT,
    "mode" "CalendarMode" NOT NULL,
    "minimum" INTEGER NOT NULL,
    "openWeekdays" JSONB,
    "weekdayMinimums" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "Process" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Process_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "BrandProcess" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "processId" TEXT NOT NULL,
    "validFrom" TEXT NOT NULL,
    "validTo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrandProcess_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "CoverageRule" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "brandProcessId" TEXT NOT NULL,
    "validFrom" TEXT NOT NULL,
    "validTo" TEXT,
    "mode" "CalendarMode",
    "minimum" INTEGER,
    "openWeekdays" JSONB,
    "weekdayMinimums" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoverageRule_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "CoverageOverride" (
    "workspaceId" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "brandProcessId" TEXT,
    "isOpen" BOOLEAN,
    "minimum" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoverageOverride_pkey" PRIMARY KEY ("workspaceId","scopeKey","date")
);

-- CreateTable
CREATE TABLE "Holiday" (
    "workspaceId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("workspaceId","date")
);

-- CreateTable
CREATE TABLE "Allocation" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "brandProcessId" TEXT NOT NULL,
    "type" "AllocationType" NOT NULL,
    "cost" INTEGER NOT NULL,
    "validFrom" TEXT NOT NULL,
    "validTo" TEXT,
    "exclusiveStartMinute" INTEGER,
    "exclusiveEndMinute" INTEGER,
    "incompatibilityGroup" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Allocation_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "Availability" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDateExclusive" TEXT NOT NULL,
    "type" "AvailabilityType" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Availability_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "GuardStatus" (
    "workspaceId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "plannedStatus" "PlannedStatus" NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuardStatus_pkey" PRIMARY KEY ("workspaceId","employeeId","date")
);

-- CreateTable
CREATE TABLE "RosterMonth" (
    "workspaceId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "nextVersion" INTEGER NOT NULL DEFAULT 1,
    "draftRunId" TEXT,
    "publishedRunId" TEXT,

    CONSTRAINT "RosterMonth_pkey" PRIMARY KEY ("workspaceId","month")
);

-- CreateTable
CREATE TABLE "RosterRun" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "parentRunId" TEXT,
    "status" "RunStatus" NOT NULL DEFAULT 'DRAFT',
    "inputRevision" INTEGER NOT NULL,
    "asOfDate" TEXT NOT NULL,
    "configSnapshot" JSONB NOT NULL,
    "planSnapshot" JSONB NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "solverVersion" TEXT NOT NULL,
    "outcome" "RunOutcome" NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RosterRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_tokenHash_key" ON "Workspace"("tokenHash");

-- CreateIndex
CREATE INDEX "Pod_workspaceId_leadEmployeeId_idx" ON "Pod"("workspaceId", "leadEmployeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Pod_workspaceId_name_key" ON "Pod"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "Employee_workspaceId_podId_idx" ON "Employee"("workspaceId", "podId");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_workspaceId_code_key" ON "Employee"("workspaceId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_workspaceId_code_key" ON "Brand"("workspaceId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Process_workspaceId_code_key" ON "Process"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "BrandProcess_workspaceId_brandId_processId_validFrom_idx" ON "BrandProcess"("workspaceId", "brandId", "processId", "validFrom");

-- CreateIndex
CREATE INDEX "BrandProcess_workspaceId_processId_idx" ON "BrandProcess"("workspaceId", "processId");

-- CreateIndex
CREATE UNIQUE INDEX "BrandProcess_workspaceId_brandId_id_key" ON "BrandProcess"("workspaceId", "brandId", "id");

-- CreateIndex
CREATE INDEX "CoverageRule_workspaceId_brandProcessId_validFrom_idx" ON "CoverageRule"("workspaceId", "brandProcessId", "validFrom");

-- CreateIndex
CREATE INDEX "CoverageOverride_workspaceId_brandId_brandProcessId_date_idx" ON "CoverageOverride"("workspaceId", "brandId", "brandProcessId", "date");

-- CreateIndex
CREATE INDEX "Allocation_workspaceId_employeeId_brandProcessId_validFrom_idx" ON "Allocation"("workspaceId", "employeeId", "brandProcessId", "validFrom");

-- CreateIndex
CREATE INDEX "Allocation_workspaceId_brandProcessId_idx" ON "Allocation"("workspaceId", "brandProcessId");

-- CreateIndex
CREATE INDEX "Availability_workspaceId_employeeId_startDate_endDateExclus_idx" ON "Availability"("workspaceId", "employeeId", "startDate", "endDateExclusive");

-- CreateIndex
CREATE INDEX "GuardStatus_workspaceId_date_idx" ON "GuardStatus"("workspaceId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "RosterRun_workspaceId_month_id_key" ON "RosterRun"("workspaceId", "month", "id");

-- CreateIndex
CREATE UNIQUE INDEX "RosterRun_workspaceId_month_version_key" ON "RosterRun"("workspaceId", "month", "version");

-- AddForeignKey
ALTER TABLE "Pod" ADD CONSTRAINT "Pod_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pod" ADD CONSTRAINT "Pod_workspaceId_leadEmployeeId_fkey" FOREIGN KEY ("workspaceId", "leadEmployeeId") REFERENCES "Employee"("workspaceId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_workspaceId_podId_fkey" FOREIGN KEY ("workspaceId", "podId") REFERENCES "Pod"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Brand" ADD CONSTRAINT "Brand_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Process" ADD CONSTRAINT "Process_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandProcess" ADD CONSTRAINT "BrandProcess_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "Brand"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandProcess" ADD CONSTRAINT "BrandProcess_workspaceId_processId_fkey" FOREIGN KEY ("workspaceId", "processId") REFERENCES "Process"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoverageRule" ADD CONSTRAINT "CoverageRule_workspaceId_brandProcessId_fkey" FOREIGN KEY ("workspaceId", "brandProcessId") REFERENCES "BrandProcess"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoverageOverride" ADD CONSTRAINT "CoverageOverride_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "Brand"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoverageOverride" ADD CONSTRAINT "CoverageOverride_workspaceId_brandId_brandProcessId_fkey" FOREIGN KEY ("workspaceId", "brandId", "brandProcessId") REFERENCES "BrandProcess"("workspaceId", "brandId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Holiday" ADD CONSTRAINT "Holiday_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Allocation" ADD CONSTRAINT "Allocation_workspaceId_employeeId_fkey" FOREIGN KEY ("workspaceId", "employeeId") REFERENCES "Employee"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Allocation" ADD CONSTRAINT "Allocation_workspaceId_brandProcessId_fkey" FOREIGN KEY ("workspaceId", "brandProcessId") REFERENCES "BrandProcess"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Availability" ADD CONSTRAINT "Availability_workspaceId_employeeId_fkey" FOREIGN KEY ("workspaceId", "employeeId") REFERENCES "Employee"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuardStatus" ADD CONSTRAINT "GuardStatus_workspaceId_employeeId_fkey" FOREIGN KEY ("workspaceId", "employeeId") REFERENCES "Employee"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterMonth" ADD CONSTRAINT "RosterMonth_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterMonth" ADD CONSTRAINT "RosterMonth_workspaceId_month_draftRunId_fkey" FOREIGN KEY ("workspaceId", "month", "draftRunId") REFERENCES "RosterRun"("workspaceId", "month", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "RosterMonth" ADD CONSTRAINT "RosterMonth_workspaceId_month_publishedRunId_fkey" FOREIGN KEY ("workspaceId", "month", "publishedRunId") REFERENCES "RosterRun"("workspaceId", "month", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "RosterRun" ADD CONSTRAINT "RosterRun_workspaceId_month_fkey" FOREIGN KEY ("workspaceId", "month") REFERENCES "RosterMonth"("workspaceId", "month") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterRun" ADD CONSTRAINT "RosterRun_workspaceId_month_parentRunId_fkey" FOREIGN KEY ("workspaceId", "month", "parentRunId") REFERENCES "RosterRun"("workspaceId", "month", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;


-- Business dates are ISO date-only values. Reject ambiguous or invalid dates.
CREATE FUNCTION smartroster_iso_date(value text) RETURNS boolean
LANGUAGE SQL IMMUTABLE STRICT AS $$
  SELECT CASE WHEN value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    THEN to_char(value::date, 'YYYY-MM-DD') = value ELSE FALSE END
$$;

ALTER TABLE "Workspace" ADD CHECK ("revision" >= 0 AND smartroster_iso_date("asOfDate"));
ALTER TABLE "Employee" ADD CHECK (
  "dailyCapacity" BETWEEN 1 AND 100 AND "weeklyOffCount" BETWEEN 0 AND 7
  AND "maxConsecutiveWorkDays" BETWEEN 1 AND 14
  AND "fixedOffWeekdays" <@ ARRAY[1,2,3,4,5,6,7]
  AND "preferredOffWeekdays" <@ ARRAY[1,2,3,4,5,6,7]
  AND smartroster_iso_date("employmentFrom")
  AND ("employmentTo" IS NULL OR (smartroster_iso_date("employmentTo") AND "employmentTo" > "employmentFrom"))
);
ALTER TABLE "Brand" ADD CHECK ("minimum" >= 0 AND smartroster_iso_date("validFrom")
  AND ("validTo" IS NULL OR (smartroster_iso_date("validTo") AND "validTo" > "validFrom")));
ALTER TABLE "BrandProcess" ADD CHECK (smartroster_iso_date("validFrom")
  AND ("validTo" IS NULL OR (smartroster_iso_date("validTo") AND "validTo" > "validFrom")));
ALTER TABLE "CoverageRule" ADD CHECK (("minimum" IS NULL OR "minimum" >= 0) AND smartroster_iso_date("validFrom")
  AND ("validTo" IS NULL OR (smartroster_iso_date("validTo") AND "validTo" > "validFrom")));
ALTER TABLE "CoverageOverride" ADD CHECK (smartroster_iso_date("date") AND ("isOpen" IS NOT NULL OR "minimum" IS NOT NULL)
  AND ("minimum" IS NULL OR "minimum" >= 0)
  AND "scopeKey" = COALESCE('process:' || "brandProcessId", 'brand:' || "brandId"));
ALTER TABLE "Holiday" ADD CHECK (smartroster_iso_date("date"));
ALTER TABLE "Allocation" ADD CHECK ("cost" BETWEEN 1 AND 100 AND smartroster_iso_date("validFrom")
  AND ("validTo" IS NULL OR (smartroster_iso_date("validTo") AND "validTo" > "validFrom"))
  AND (("exclusiveStartMinute" IS NULL AND "exclusiveEndMinute" IS NULL)
    OR ("exclusiveStartMinute" IS NOT NULL AND "exclusiveEndMinute" IS NOT NULL
      AND "exclusiveStartMinute" >= 0 AND "exclusiveEndMinute" <= 1440
      AND "exclusiveStartMinute" < "exclusiveEndMinute")));
ALTER TABLE "Availability" ADD CHECK (smartroster_iso_date("startDate")
  AND smartroster_iso_date("endDateExclusive") AND "endDateExclusive" > "startDate");
CREATE UNIQUE INDEX "Availability_active_exact_key"
  ON "Availability" ("workspaceId","employeeId","type","startDate","endDateExclusive") WHERE "active";
ALTER TABLE "GuardStatus" ADD CHECK (smartroster_iso_date("date"));
ALTER TABLE "RosterMonth" ADD CHECK ("nextVersion" > 0 AND smartroster_iso_date("month" || '-01'));
ALTER TABLE "RosterRun" ADD CHECK ("version" > 0 AND "inputRevision" >= 0 AND "schemaVersion" > 0
  AND smartroster_iso_date("asOfDate") AND (("status" = 'PUBLISHED') = ("publishedAt" IS NOT NULL)));

-- Once inserted, a version can only transition from draft to published.
CREATE FUNCTION smartroster_immutable_run() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."status" = 'DRAFT' AND NEW."status" = 'PUBLISHED'
    AND (to_jsonb(NEW) - ARRAY['status','publishedAt']) = (to_jsonb(OLD) - ARRAY['status','publishedAt'])
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Roster versions are immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER "RosterRun_immutable" BEFORE UPDATE OR DELETE ON "RosterRun"
  FOR EACH ROW EXECUTE FUNCTION smartroster_immutable_run();
