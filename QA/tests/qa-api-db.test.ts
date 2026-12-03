import { afterAll, describe, expect, it } from "vitest";
import { createDemoInput } from "../../src/demo/seed";
import { connectDatabase } from "../../src/lib/db";
import type { RosterBase } from "../../src/lib/contracts";
import { commitChange } from "../../src/services/changes";
import { getConfiguration, updateConfiguration } from "../../src/services/configuration";
import { generateMonth, getRoster, publishMonth } from "../../src/services/roster";
import { createWorkspace } from "../../src/services/workspace";
import { assertSafeLocalDbUrl } from "./qa-db-safety";
import { verifyPlanIndependently } from "./qa-independent-oracle";

const url = assertSafeLocalDbUrl(process.env.TEST_DATABASE_URL, "smartroster_test");
const db = connectDatabase(url);
afterAll(() => db.$disconnect());

const month = "2026-12";
const baseOf = (v: { revision: number; baseRunId: string | null }): RosterBase => ({
  month,
  revision: v.revision,
  baseRunId: v.baseRunId,
});

describe("QA Phase 2, 3, 4, 5, 8: Master Data CRUD, Validation Fixes & Persistence", () => {
  it("QA-P2-01..08: exercises CRUD, read-only responsibility identity, strict remove rejection, and pre-DB date/time validation", async () => {
    const { token, id: workspaceId } = await createWorkspace(db);
    const cfg0 = await getConfiguration(db, token);
    expect(cfg0.config.employees).toHaveLength(32);

    // 1. Pod CRUD & duplicate pod name rejection
    const podCreate = await updateConfiguration(db, token, cfg0.revision, {
      kind: "pod",
      record: { name: "QA Pod", active: true },
    });
    expect(podCreate.id).toBeTruthy();
    await expect(
      updateConfiguration(db, token, podCreate.revision, { kind: "pod", record: { name: "QA Pod", active: true } }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });

    // 2. Employee CRUD & Pod Lead assignment constraints
    const empBase = cfg0.config.employees[0];
    const empCreate = await updateConfiguration(db, token, podCreate.revision, {
      kind: "employee",
      record: {
        name: "QA Member",
        podId: podCreate.id!,
        employmentFrom: "2026-12-01",
        dailyCapacity: 100,
        weeklyOffCount: 1,
        fixedOffWeekdays: [],
        preferredOffWeekdays: [6],
        maxConsecutiveWorkDays: 6,
        holidaysOff: false,
      },
    });
    await expect(
      updateConfiguration(db, token, empCreate.revision, {
        kind: "pod",
        id: podCreate.id,
        record: { name: "QA Pod", leadEmployeeId: "E01", active: true },
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await expect(
      updateConfiguration(db, token, empCreate.revision, {
        kind: "pod",
        id: podCreate.id,
        record: { name: "QA Pod", active: false },
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const podLeadSet = await updateConfiguration(db, token, empCreate.revision, {
      kind: "pod",
      id: podCreate.id,
      record: { name: "QA Pod", leadEmployeeId: empCreate.id, active: true },
    });
    await expect(
      updateConfiguration(db, token, podLeadSet.revision, {
        kind: "employee",
        id: empCreate.id,
        record: { ...empBase, name: "QA Member", podId: "P1", employmentFrom: "2026-12-01", fixedOffWeekdays: [] },
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });

    // Ending a pod lead on or before asOfDate (with valid employmentFrom < employmentTo) must fail
    await expect(
      updateConfiguration(db, token, podLeadSet.revision, {
        kind: "employee",
        id: empCreate.id,
        record: {
          name: "QA Member", podId: podCreate.id!, employmentFrom: "2026-11-25", employmentTo: "2026-12-01",
          dailyCapacity: 100, weeklyOffCount: 1, fixedOffWeekdays: [], preferredOffWeekdays: [6], maxConsecutiveWorkDays: 6, holidaysOff: false,
        },
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });

    // BUG-01 FIX: Reversed/equal employment range rejected BEFORE PostgreSQL write (never P2039!)
    expect(() =>
      updateConfiguration(db, token, podLeadSet.revision, {
        kind: "employee",
        id: empCreate.id,
        record: {
          name: "QA Member", podId: podCreate.id!, employmentFrom: "2026-12-01", employmentTo: "2026-12-01",
          dailyCapacity: 100, weeklyOffCount: 1, fixedOffWeekdays: [], preferredOffWeekdays: [6], maxConsecutiveWorkDays: 6, holidaysOff: false,
        },
      }),
    ).toThrow(/Employment end date must be after the start date/);

    // 3. Brand, Process, BrandProcess CRUD & BUG-02 FIX (BrandProcess identity immutable)
    const brandRes = await updateConfiguration(db, token, podLeadSet.revision, {
      kind: "brand",
      record: { name: "QA Brand", validFrom: "2026-12-01", mode: "EXCEPT_SUNDAYS_HOLIDAYS", minimum: 1 },
    });
    const brand2Res = await updateConfiguration(db, token, brandRes.revision, {
      kind: "brand",
      record: { name: "QA Brand 2", validFrom: "2026-12-01", mode: "ALL_DAYS", minimum: 1 },
    });
    const procRes = await updateConfiguration(db, token, brand2Res.revision, {
      kind: "process",
      record: { name: "QA Process", active: true },
    });
    const bpRes = await updateConfiguration(db, token, procRes.revision, {
      kind: "responsibility",
      record: { brandId: brandRes.id!, processId: procRes.id!, validFrom: "2026-12-01" },
    });

    // BUG-02 FIX: Changing brandId on an existing BrandProcess rejects cleanly with INVALID_INPUT (not 404 NOT_FOUND!)
    await expect(
      updateConfiguration(db, token, bpRes.revision, {
        kind: "responsibility",
        id: bpRes.id,
        record: { brandId: brand2Res.id!, processId: procRes.id!, validFrom: "2026-12-01" },
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });

    // End-dating an existing responsibility and adding replacement works
    const bpEnd = await updateConfiguration(db, token, bpRes.revision, {
      kind: "responsibility",
      id: bpRes.id,
      record: { brandId: brandRes.id!, processId: procRes.id!, validFrom: "2026-12-01", validTo: "2026-12-15" },
    });

    // 4. Allocations: duplicate overlap rejected, non-overlapping allowed, invalid exclusive window rejected pre-DB
    const alloc1 = await updateConfiguration(db, token, bpEnd.revision, {
      kind: "allocation",
      record: {
        employeeId: empCreate.id!, brandProcessId: bpRes.id!, type: "PRIMARY", cost: 40,
        validFrom: "2026-12-01", validTo: "2026-12-10",
      },
    });
    await expect(
      updateConfiguration(db, token, alloc1.revision, {
        kind: "allocation",
        record: {
          employeeId: empCreate.id!, brandProcessId: bpRes.id!, type: "BACKUP", cost: 40,
          validFrom: "2026-12-08",
        },
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const alloc2 = await updateConfiguration(db, token, alloc1.revision, {
      kind: "allocation",
      record: {
        employeeId: empCreate.id!, brandProcessId: bpRes.id!, type: "PRIMARY", cost: 40,
        validFrom: "2026-12-10", validTo: "2026-12-15",
      },
    });

    // 5. BUG-01 FIX: All invalid date/time ranges across master entities rejected BEFORE DB write without advancing revision
    const revBeforeInvalid = alloc2.revision;
    expect(() =>
      updateConfiguration(db, token, revBeforeInvalid, {
        kind: "brand",
        record: { name: "Bad Brand", validFrom: "2026-12-10", validTo: "2026-12-10", mode: "ALL_DAYS", minimum: 1 },
      }),
    ).toThrow(/Brand end date must be after the start date/);
    expect(() =>
      updateConfiguration(db, token, revBeforeInvalid, {
        kind: "responsibility",
        record: { brandId: brandRes.id!, processId: procRes.id!, validFrom: "2026-12-15", validTo: "2026-12-15" },
      }),
    ).toThrow(/Brand process end date must be after the start date/);
    expect(() =>
      updateConfiguration(db, token, revBeforeInvalid, {
        kind: "rule",
        record: { brandProcessId: bpRes.id!, validFrom: "2026-12-15", validTo: "2026-12-10" },
      }),
    ).toThrow(/Rule end date must be after the start date/);
    expect(() =>
      updateConfiguration(db, token, revBeforeInvalid, {
        kind: "allocation",
        record: {
          employeeId: empCreate.id!, brandProcessId: bpRes.id!, type: "PRIMARY", cost: 20,
          validFrom: "2026-12-01", exclusiveStartMinute: 800, exclusiveEndMinute: 700,
        },
      }),
    ).toThrow(/Exclusive shift end time must be after the start time/);
    expect(() =>
      updateConfiguration(db, token, revBeforeInvalid, {
        kind: "availability",
        record: { employeeId: empCreate.id!, type: "LEAVE", startDate: "2026-12-10", endDateExclusive: "2026-12-10", active: true },
      }),
    ).toThrow(/Availability end date must be after the start date/);

    // 6. BUG-04 FIX: Unsupported remove:true rejected strictly by masterSchema instead of silently updating
    expect(() =>
      updateConfiguration(db, token, revBeforeInvalid, {
        kind: "employee",
        id: empCreate.id,
        remove: true,
        record: {
          name: "Should Fail", podId: podCreate.id!, employmentFrom: "2026-12-01", dailyCapacity: 100,
          weeklyOffCount: 1, fixedOffWeekdays: [], preferredOffWeekdays: [6], maxConsecutiveWorkDays: 6, holidaysOff: false,
        },
      } as unknown),
    ).toThrow(/Unrecognized key/);
    expect((await getConfiguration(db, token)).revision).toBe(revBeforeInvalid);

    // Holiday & Override remove=true works
    const holAdd = await updateConfiguration(db, token, revBeforeInvalid, {
      kind: "holiday",
      record: { date: "2026-12-28", label: "Temp Holiday" },
    });
    const holDel = await updateConfiguration(db, token, holAdd.revision, {
      kind: "holiday",
      record: { date: "2026-12-28", label: "Temp Holiday" },
      remove: true,
    });
    expect(
      (await getConfiguration(db, token)).config.holidays.some(h => h.date === "2026-12-28"),
    ).toBe(false);

    const dbCount = await db.employee.count({ where: { workspaceId } });
    expect(dbCount).toBe(33);
    expect((await getConfiguration(db, token)).revision).toBe(holDel.revision);
  });

  it("QA-P3/P4/P8: tests leave cancellation, post-gen rule changes, ended allocations, OFF_SWAP, and oracle check", async () => {
    const { token } = await createWorkspace(db);
    const v0 = await getRoster(db, token, month);
    const gen = await generateMonth(db, token, baseOf(v0));
    expect(gen.report.publishable).toBe(true);
    const view = await getRoster(db, token, month);

    const oracle = verifyPlanIndependently({ ...view.config, month, asOfDate: view.asOfDate, guards: view.plan!.guards }, view.plan!);
    expect(oracle.violations).toEqual([]);

    // Add leave on E01 Dec 16 -> leaves gap; then cancel (active=false) -> restores validity
    const leaveCommit = await commitChange(db, token, baseOf(view), {
      type: "AVAILABILITY",
      event: { id: "new", employeeId: "E01", startDate: "2026-12-16", endDateExclusive: "2026-12-17", type: "LEAVE", active: true },
    });
    expect(leaveCommit.report.metrics.missingHeadcount).toBe(3);

    const cfgAfterLeave = await getConfiguration(db, token);
    const leaveEvent = cfgAfterLeave.config.availability.find(a => a.employeeId === "E01" && a.startDate === "2026-12-16")!;
    const cancelled = await updateConfiguration(db, token, cfgAfterLeave.revision, {
      kind: "availability",
      id: leaveEvent.id,
      record: { ...leaveEvent, active: false },
    });
    const afterCancelView = await getRoster(db, token, month);
    const regen = await generateMonth(db, token, { month, revision: cancelled.revision, baseRunId: afterCancelView.baseRunId });
    expect(regen.report.metrics.missingHeadcount).toBe(0);
    expect(regen.report.publishable).toBe(true);

    // BUG-05: Standalone single-day SET_STATUS rejected; OFF_SWAP on fixed off rejected
    const afterRegen = await getRoster(db, token, month);
    expect(() =>
      commitChange(db, token, baseOf(afterRegen), { type: "SET_STATUS", employeeId: "E01", date: "2026-12-16", plannedStatus: "WEEKLY_OFF" } as unknown),
    ).toThrow(/Check the fields/);
    await expect(
      commitChange(db, token, baseOf(afterRegen), { type: "OFF_SWAP", employeeId: "E01", from: "2026-12-06", to: "2026-12-05" }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });

    // End-dating an allocation (E05 backup on B01-CS) stops future backup assignment on regeneration
    const cfgBeforeEnd = await getConfiguration(db, token);
    const e05Backup = cfgBeforeEnd.config.allocations.find(a => a.employeeId === "E05" && a.brandProcessId === "B01-CS")!;
    const endedAlloc = await updateConfiguration(db, token, cfgBeforeEnd.revision, {
      kind: "allocation",
      id: e05Backup.id,
      record: { ...e05Backup, validTo: "2026-12-10" },
    });
    const afterEndView = await getRoster(db, token, month);
    const regenAfterEnd = await generateMonth(db, token, { month, revision: endedAlloc.revision, baseRunId: afterEndView.baseRunId });
    expect(regenAfterEnd.report.publishable).toBe(true);
    const afterEndLatest = await getRoster(db, token, month);
    await publishMonth(db, token, baseOf(afterEndLatest));
    const pubSnapshot = await getRoster(db, token, month, "published");
    const overrideRes = await updateConfiguration(db, token, pubSnapshot.revision, {
      kind: "override",
      record: { brandId: "B21", brandProcessId: "B21-CS", date: "2026-12-16", minimum: 2 },
    });
    const liveAfterRule = await getRoster(db, token, month, "live");
    expect(liveAfterRule.report?.metrics.missingHeadcount).toBe(1);
    const pubAfterRule = await getRoster(db, token, month, "published");
    expect(pubAfterRule.plan).toEqual(pubSnapshot.plan);
    expect(pubAfterRule.report?.metrics.missingHeadcount).toBe(0);
    expect(liveAfterRule.revision).toBe(overrideRes.revision);
  });

  it("QA-P5/P6: checks generateMonth vs getRoster diagnostics and sequential Dec -> Jan -> Feb publication", async () => {
    const input = createDemoInput();
    input.allocations = input.allocations.filter(a => !(a.type === "BACKUP" && a.brandProcessId.startsWith("B01-")));
    const { token: tInfeas } = await createWorkspace(db, input);
    const initial = await getRoster(db, tInfeas, month);
    const gen = await generateMonth(db, tInfeas, baseOf(initial));
    expect(gen.run.outcome).toBe("PROVEN_INFEASIBLE");
    expect(gen.report.publishable).toBe(false);
    const loaded = await getRoster(db, tInfeas, month);
    expect(loaded.diagnostics.some(d => d.code === "STRUCTURAL_INFEASIBILITY")).toBe(true);
    expect(loaded.canPublish).toBe(false);

    // Sequential Dec -> Jan -> Feb 2027 generation and publication
    const { token } = await createWorkspace(db);
    const dec0 = await getRoster(db, token, "2026-12");
    const decGen = await generateMonth(db, token, baseOf(dec0));
    expect(decGen.report.publishable).toBe(true);
    await publishMonth(db, token, { month: "2026-12", revision: decGen.revision, baseRunId: decGen.run.id });

    const jan0 = await getRoster(db, token, "2027-01");
    const janGen = await generateMonth(db, token, { month: "2027-01", revision: jan0.revision, baseRunId: null });
    expect(janGen.report.publishable).toBe(true);
    await publishMonth(db, token, { month: "2027-01", revision: janGen.revision, baseRunId: janGen.run.id });

    const feb0 = await getRoster(db, token, "2027-02");
    const febGen = await generateMonth(db, token, { month: "2027-02", revision: feb0.revision, baseRunId: null });
    expect(febGen.report.publishable).toBe(true);
    const febView = await getRoster(db, token, "2027-02");
    const febOracle = verifyPlanIndependently({ ...febView.config, month: "2027-02", asOfDate: febView.asOfDate, guards: febView.plan!.guards }, febView.plan!);
    expect(febOracle.violations).toEqual([]);
  });
});
