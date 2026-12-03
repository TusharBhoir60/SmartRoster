import { afterAll, describe, expect, it } from "vitest";
import { createDemoInput } from "../../src/demo/seed";
import { generateRoster, validateRoster } from "../../src/engine";
import { connectDatabase } from "../../src/lib/db";
import type { RosterBase, RosterView } from "../../src/lib/contracts";
import { commitChange, previewChange } from "../../src/services/changes";
import { getConfiguration, updateConfiguration } from "../../src/services/configuration";
import { generateMonth, getRoster, publishMonth } from "../../src/services/roster";
import { createWorkspace, resetWorkspace } from "../../src/services/workspace";
import { allocation, tiny } from "../fixtures/tiny";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a migrated, isolated local smartroster_test database.");
const target = new URL(url);
if (!["127.0.0.1", "localhost", "[::1]"].includes(target.hostname) || !/^\/smartroster_test(?:_[a-z0-9]+)?$/.test(target.pathname)) {
  throw new Error("Integration tests require a local database named smartroster_test.");
}
const db = connectDatabase(url);
afterAll(() => db.$disconnect());

const month = "2026-12";
const request = (view: Pick<RosterView, "revision" | "baseRunId">): RosterBase => ({ month, ...view });
const leave = (employeeId: string, date = "2026-12-16", end = "2026-12-17") => ({
  type: "AVAILABILITY" as const, event: { id: "new", employeeId, startDate: date, endDateExclusive: end, type: "LEAVE" as const, active: true },
});
async function generated(token: string) {
  const initial = await getRoster(db, token, month);
  const result = await generateMonth(db, token, request(initial));
  expect(result.report.metrics.missingHeadcount).toBe(0);
  expect(result.report.publishable).toBe(true);
  return getRoster(db, token, month);
}
function work(view: RosterView, employee: string, date: string) {
  return view.plan?.entries.find(row => row.employeeId === employee && row.date === date);
}

describe("PostgreSQL round trip and configuration", () => {
  it("T01 seeds a scoped 32/25/4 dataset and round-trips the real generator result", async () => {
    const { token, id } = await createWorkspace(db);
    const loaded = await getConfiguration(db, token);
    expect(loaded.config.employees).toHaveLength(32);
    expect(loaded.config.brands).toHaveLength(25);
    expect(loaded.config.pods.map(pod => pod.leadEmployeeId)).toEqual(["E01", "E09", "E17", "E25"]);
    expect(loaded.knownGuards).toHaveLength(192);
    expect(loaded.config.brandProcesses).toHaveLength(41);
    const view = await generated(token);
    const seed = createDemoInput();
    const comparable = generateRoster(seed);
    expect(view.plan).toEqual(comparable.plan);
    expect(view.report?.metrics).toEqual(comparable.validation.metrics);
    expect(validateRoster(view.plan, seed).publishable).toBe(true);
    const stored = await db.rosterRun.findUniqueOrThrow({ where: { id: view.baseRunId! } });
    expect(stored.workspaceId).toBe(id);
    expect(stored.planSnapshot).toEqual(view.plan);
    expect(stored.configSnapshot).toMatchObject({ month, revision: 1 });
  });

  it("T02/T29 persists new master records and rejects invalid ranges or references without advancing revision", async () => {
    const { token } = await createWorkspace(db);
    const initial = await getConfiguration(db, token);
    const addPod = await updateConfiguration(db, token, initial.revision, { kind: "pod", record: { name: "Returns" } });
    const addEmployee = await updateConfiguration(db, token, addPod.revision, { kind: "employee",
      record: { ...initial.config.employees[0], name: "New member", podId: addPod.id, employmentFrom: "2026-12-02", employmentTo: "2026-12-20" } });
    await expect(updateConfiguration(db, token, addEmployee.revision, { kind: "pod", id: addPod.id,
      record: { name: "Returns", leadEmployeeId: "E01" } })).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const addBrand = await updateConfiguration(db, token, addEmployee.revision, { kind: "brand",
      record: { name: "Managed Brand", mode: "ALL_DAYS", minimum: 0, validFrom: "2026-12-01", weekdayMinimums: { "2": 0 } } });
    const addProcess = await updateConfiguration(db, token, addBrand.revision, { kind: "process", record: { name: "Returns QA" } });
    const addResp = await updateConfiguration(db, token, addProcess.revision, { kind: "responsibility",
      record: { brandId: addBrand.id, processId: addProcess.id, validFrom: "2026-12-01" } });
    const addRule = await updateConfiguration(db, token, addResp.revision, { kind: "rule",
      record: { brandProcessId: addResp.id, minimum: 0, validFrom: "2026-12-01", openWeekdays: [2, 3] } });
    const auth = { employeeId: addEmployee.id, brandProcessId: addResp.id, type: "PRIMARY", cost: 20,
      validFrom: "2026-12-01", validTo: "2026-12-10" };
    const added = await updateConfiguration(db, token, addRule.revision, { kind: "allocation", record: auth });
    await expect(updateConfiguration(db, token, added.revision, { kind: "allocation", record: { ...auth, cost: 30 } }))
      .rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await expect(updateConfiguration(db, token, added.revision, { kind: "override",
      record: { brandId: addBrand.id, brandProcessId: addResp.id, date: "2026-12-13", minimum: 2 } }))
      .rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const newHoliday = await updateConfiguration(db, token, added.revision, { kind: "holiday",
      record: { date: "2026-12-02", label: "New label" } });
    const ended = await updateConfiguration(db, token, newHoliday.revision, { kind: "allocation", id: added.id,
      record: { ...auth, validTo: "2026-12-07" } });
    const cfg = await getConfiguration(db, token);
    expect(cfg.revision).toBe(ended.revision);
    expect(cfg.config.allocations.find(row => row.id === added.id)?.validTo).toBe("2026-12-07");
    const view = await generated(token);
    expect(work(view, addEmployee.id!, "2026-12-01")).toBeUndefined();
    expect(work(view, addEmployee.id!, "2026-12-20")).toBeUndefined();
    expect(work(view, addEmployee.id!, "2026-12-02")?.assignments.map(item => item.brandProcessId)).toEqual([addResp.id]);
    expect(work(view, addEmployee.id!, "2026-12-08")?.assignments).toEqual([]);
  });

  it("T26 filters foreign run/record IDs, applies composite ownership and rotates only the caller's demo", async () => {
    const a = await createWorkspace(db);
    const b = await createWorkspace(db);
    const secret = await updateConfiguration(db, a.token, 0, { kind: "pod", record: { name: "Isolated Finance" } });
    const aView = await generated(a.token);
    const bView = await generated(b.token);
    expect((await getConfiguration(db, b.token)).config.pods.every(pod => pod.name !== "Isolated Finance")).toBe(true);
    await expect(updateConfiguration(db, b.token, bView.revision, { kind: "pod", id: secret.id,
      record: { name: "Forged" } })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateConfiguration(db, b.token, bView.revision, { kind: "employee", id: "E01",
      record: { ...createDemoInput().employees[0], podId: secret.id } })).rejects.toMatchObject({ code: "P2003" });
    await expect(generateMonth(db, b.token, { ...request(bView), baseRunId: aView.baseRunId })).rejects.toMatchObject({ code: "STALE_REVISION" });
    await expect(getConfiguration(db, "0".repeat(64))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await getConfiguration(db, b.token)).revision).toBe(bView.revision);
    const replacement = await resetWorkspace(db, a.token, aView.revision);
    expect(replacement.token).not.toBe(a.token);
    await expect(getRoster(db, a.token, month)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await getRoster(db, replacement.token, month)).plan).toBeNull();
    expect((await getRoster(db, b.token, month)).baseRunId).toBe(bView.baseRunId);
    expect(await db.rosterRun.count({ where: { workspaceId: a.id } })).toBe(1);
  });
});

describe("transactional roster lifecycle", () => {
  it("T17/T24 publishes immutable snapshots, shows live leave gaps, creates and publishes a repair revision", async () => {
    const { token } = await createWorkspace(db);
    const v1 = await generated(token);
    const published = await publishMonth(db, token, request(v1));
    const historic = await getRoster(db, token, month, "published");
    const configBefore = historic.config;
    expect(historic.selected?.status).toBe("PUBLISHED");
    await expect(db.rosterRun.update({ where: { id: v1.baseRunId! }, data: { planSnapshot: {} } })).rejects.toThrow();
    const current = await getRoster(db, token, month);
    const preview = await previewChange(db, token, request(current), leave("E01"));
    expect(preview.candidateMetrics.missingHeadcount).toBe(3);
    expect(preview.suggestedSelections.map(item => item.employeeId)).toEqual(["E05", "E05", "E06"]);
    expect((await getRoster(db, token, month)).revision).toBe(published.revision);

    const v2 = await commitChange(db, token, request(current), leave("E01"), preview.suggestedSelections);
    expect(v2.report.publishable).toBe(true);
    expect(v2.run.parentRunId).toBe(historic.selected?.id);
    expect((await getRoster(db, token, month, "live")).report?.metrics.missingHeadcount).toBe(3);
    expect((await getRoster(db, token, month, "published")).plan).toEqual(historic.plan);
    const pv2 = await publishMonth(db, token, { month, revision: v2.revision, baseRunId: v2.run.id });
    expect((await getRoster(db, token, month, "live")).report?.metrics.missingHeadcount).toBe(0);
    const employee = configBefore.employees.find(item => item.id === "E01")!;
    await updateConfiguration(db, token, pv2.revision, { kind: "employee", id: employee.id, record: { ...employee, name: "Changed after publish" } });
    const selected = await getRoster(db, token, month, "published", 1);
    expect(selected.config).toEqual(configBefore);
    expect(selected.plan).toEqual(historic.plan);
    expect(selected.report?.publishable).toBe(true);
    expect(selected.publishedVersions.map(item => item.version)).toEqual([2, 1]);
  });

  it("T18/T21 rolls back staged availability when the combined selection is unsafe and permits leave alone", async () => {
    const { token, id } = await createWorkspace(db);
    const view = await generated(token);
    const change = leave("E01");
    const preview = await previewChange(db, token, request(view), change);
    const bad = preview.suggestedSelections.map(item => ({ ...item, employeeId: "E05" }));
    await expect(commitChange(db, token, request(view), change, bad)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    expect(await db.availability.count({ where: { workspaceId: id, employeeId: "E01" } })).toBe(0);
    expect(await db.rosterRun.count({ where: { workspaceId: id } })).toBe(1);
    expect((await getConfiguration(db, token)).revision).toBe(view.revision);
    const saved = await commitChange(db, token, request(view), change);
    expect(saved.report.metrics.missingHeadcount).toBe(3);
    expect(await db.availability.count({ where: { workspaceId: id, employeeId: "E01" } })).toBe(1);
    await expect(publishMonth(db, token, { month, revision: saved.revision, baseRunId: saved.run.id }))
      .rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it("T25 accepts only one commit with the same revision and run", async () => {
    const { token, id } = await createWorkspace(db);
    const view = await generated(token);
    const change = leave("E01");
    const preview = await previewChange(db, token, request(view), change);
    const results = await Promise.allSettled([
      commitChange(db, token, request(view), change, preview.suggestedSelections),
      commitChange(db, token, request(view), change, preview.suggestedSelections),
    ]);
    expect(results.filter(item => item.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find(item => item.status === "rejected");
    expect(rejected?.reason).toMatchObject({ code: "STALE_REVISION" });
    expect(await db.availability.count({ where: { workspaceId: id, employeeId: "E01" } })).toBe(1);
    expect(await db.rosterRun.count({ where: { workspaceId: id } })).toBe(2);
  });

  it("T20/T23 preserves frozen past work and future manual locks, and permits removal only after explicit unlock", async () => {
    const seed = createDemoInput();
    seed.asOfDate = "2026-12-17";
    const { token } = await createWorkspace(db, seed);
    const view = await generated(token);
    const manualDate = "2026-12-18";
    const manual = { type: "ASSIGN_BACKUP", selection: { employeeId: "E05", date: manualDate, brandProcessId: "B01-CS" } };
    const added = await commitChange(db, token, request(view), manual);
    const cfg = await getConfiguration(db, token);
    const change = cfg.config.allocations.find(item => item.id === "E01-B01-CS")!;
    await updateConfiguration(db, token, added.revision, { kind: "allocation", id: change.id, record: { ...change, cost: 26 } });
    const before = await getRoster(db, token, month);
    await generateMonth(db, token, request(before));
    const revised = await getRoster(db, token, month);
    expect(work(revised, "E01", "2026-12-16")).toEqual(work(view, "E01", "2026-12-16"));
    expect(work(revised, "E01", "2026-12-17")?.assignments[0].cost).toBe(26);
    expect(work(revised, "E05", manualDate)?.assignments).toContainEqual(expect.objectContaining({ brandProcessId: "B01-CS", locked: true }));
    const remove = { type: "REMOVE_ASSIGNMENT", employeeId: "E05", date: manualDate, brandProcessId: "B01-CS" };
    await expect(commitChange(db, token, request(revised), remove)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const unlocked = await commitChange(db, token, request(revised), { ...remove, type: "UNLOCK" });
    const removed = await commitChange(db, token, { month, revision: unlocked.revision, baseRunId: unlocked.run.id }, remove);
    expect(removed.report.publishable).toBe(true);
    expect(work(await getRoster(db, token, month), "E05", manualDate)?.assignments.some(item => item.brandProcessId === "B01-CS")).toBe(false);
  });
});

it("T10/T23 uses actual adjacent published entries in both directions without modifying either snapshot", async () => {
  const { token } = await createWorkspace(db);
  const dec = await generated(token);
  await publishMonth(db, token, request(dec));
  const december = await getRoster(db, token, month, "published");
  const january = await getRoster(db, token, "2027-01");
  const next = await generateMonth(db, token, { month: "2027-01", revision: january.revision, baseRunId: null });
  expect(next.report.publishable).toBe(true);
  expect(next.report.boundaryComplete).toBe(true);
  const nextView = await getRoster(db, token, "2027-01");
  expect(nextView.plan?.guards.some(row => row.date === "2026-12-31" && row.source === "PUBLISHED")).toBe(true);
  await publishMonth(db, token, { month: "2027-01", revision: next.revision, baseRunId: next.run.id });
  const live = await getRoster(db, token, month, "live");
  expect(live.report?.publishable).toBe(true);
  expect(live.plan?.guards.some(row => row.date === "2027-01-01" && row.source === "PUBLISHED")).toBe(true);
  expect((await getRoster(db, token, month, "published")).plan).toEqual(december.plan);
});

it("T18 applies shared headroom across individually eligible backups and rolls back the combined writes", async () => {
  const input = tiny(["A", "B"], ["X", "Y", "Z"]);
  input.allocations = [allocation("A", "X", 40), allocation("A", "Y", 40), allocation("B", "Z", 40),
    allocation("B", "X", 40, "BACKUP"), allocation("B", "Y", 40, "BACKUP")];
  const { token, id } = await createWorkspace(db, input);
  const view = await generated(token);
  const change = leave("A");
  const preview = await previewChange(db, token, request(view), change);
  const selections = preview.backups.map(option => ({
    ...option.gap, employeeId: option.candidates[0].employeeId,
  }));
  expect(selections.map(item => item.employeeId)).toEqual(["B", "B"]);
  expect(preview.suggestedSelections).toHaveLength(1);
  await expect(commitChange(db, token, request(view), change, selections)).rejects.toMatchObject({
    code: "VALIDATION_FAILED", conflicts: [expect.objectContaining({ code: "CAPACITY_OVERLOAD" })],
  });
  expect(await db.availability.count({ where: { workspaceId: id } })).toBe(0);
  expect(await db.rosterRun.count({ where: { workspaceId: id } })).toBe(1);
  expect((await getRoster(db, token, month)).revision).toBe(view.revision);
});

it("T23 requires explicit acknowledgement to replace future locked work during an availability change", async () => {
  const { token } = await createWorkspace(db);
  const view = await generated(token);
  const date = "2026-12-18";
  await commitChange(db, token, request(view),
    { type: "ASSIGN_BACKUP", selection: { employeeId: "E05", date, brandProcessId: "B01-CS" } });
  const locked = await getRoster(db, token, month);
  const change = leave("E05", date, "2026-12-19");
  const preview = await previewChange(db, token, request(locked), change);
  expect(preview.requiresLockAcknowledgement).toBe(true);
  expect(preview.suggestedSelections).toEqual([]);
  await expect(commitChange(db, token, request(locked), change, [{ employeeId: "E06", date, brandProcessId: "B05-CS" }]))
    .rejects.toMatchObject({ code: "VALIDATION_FAILED", message: expect.stringMatching(/acknowledge/i) });
  const approved = { ...change, acknowledgeLocks: true };
  const acknowledged = await previewChange(db, token, request(locked), approved);
  expect(acknowledged.requiresLockAcknowledgement).toBe(false);
  expect(acknowledged.suggestedSelections.map(item => item.employeeId)).toEqual(["E06", "E06"]);
  const saved = await commitChange(db, token, request(locked), approved, acknowledged.suggestedSelections);
  expect(saved.report.publishable).toBe(true);
  const after = await getRoster(db, token, month);
  expect(work(after, "E05", date)?.assignments).toEqual([]);
  expect(work(locked, "E05", date)?.assignments).toContainEqual(expect.objectContaining({ brandProcessId: "B01-CS", locked: true }));
});
