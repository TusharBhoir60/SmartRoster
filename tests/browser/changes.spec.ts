import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { RosterView } from "../../src/lib/contracts";

const month = "2026-12";
async function generate(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
}
async function publish(page: Page) {
  await page.getByRole("button", { name: "Publish draft", exact: true }).click();
  await expect(page.getByText("Roster published. Its snapshot is now preserved.")).toBeVisible();
}
async function previewLeave(page: Page, id: string, date: string) {
  await page.getByRole("button", { name: "Preview a change", exact: true }).click();
  const panel = page.getByRole("region", { name: "Change preview" });
  await panel.getByLabel("Employee", { exact: true }).selectOption(id);
  await panel.getByLabel("Starts", { exact: true }).fill(date);
  await panel.getByRole("button", { name: "Preview impact" }).click();
  await expect(panel.getByRole("heading", { name: "Reviewed impact" })).toBeVisible();
  return panel;
}
async function roster(page: Page, mode = "draft"): Promise<RosterView> {
  const response = await page.request.get("/api/workspace?month=" + month + "&mode=" + mode);
  expect(response.ok()).toBe(true);
  return response.json();
}

test("T17/T24 handles three cross-brand leave gaps, safe backups, live checks and published history", async ({ page }) => {
  await generate(page);
  await publish(page);
  const panel = await previewLeave(page, "E01", "2026-12-16");
  await expect(panel.getByTestId("preview-missing")).toHaveText("0 → 3 missing slots");
  const affected = panel.getByRole("table", { name: "Affected responsibilities" });
  await expect(affected.locator("tbody tr")).toHaveCount(3);
  await expect(affected.getByRole("rowheader", { name: "Juniper Parcel · Customer support" })).toBeVisible();
  await expect(affected.getByRole("rowheader", { name: "Cedar Loom · Customer support" })).toBeVisible();
  await expect(panel.getByRole("checkbox", { name: "Kabir Das for Juniper Parcel · Customer support" })).toBeChecked();
  await expect(panel.getByRole("checkbox", { name: "Nisha Sethi for Cedar Loom · Customer support" })).toBeChecked();
  await panel.getByRole("button", { name: "Save change and selected backups" }).click();
  await expect(page.getByText("Change and selected backups saved to a new draft.")).toBeVisible();
  await expect(page.getByTestId("missing-headcount")).toHaveText("0");
  await expect(page.getByTestId("employee-E01-2026-12-16")).toHaveText("L");

  await page.getByRole("button", { name: "Live operations", exact: true }).click();
  await expect(page.getByTestId("missing-headcount")).toHaveText("3");
  await page.getByRole("button", { name: "Published snapshot", exact: true }).click();
  await expect(page.getByTestId("missing-headcount")).toHaveText("0");
  await expect(page.getByTestId("employee-E01-2026-12-16")).toHaveText("W");

  const states = page.getByLabel("Roster state");
  await states.getByRole("button", { name: "Draft", exact: true }).click();
  await publish(page);
  await page.getByRole("button", { name: "Published snapshot", exact: true }).click();
  await expect(page.getByTestId("employee-E01-2026-12-16")).toHaveText("L");
  await page.getByLabel("Published version").selectOption("1");
  await expect(page.getByTestId("employee-E01-2026-12-16")).toHaveText("W");
  await expect(page.getByText("Published 1", { exact: true })).toBeVisible();
});

test("T13/T21 distinguishes remaining multi-resource coverage and records leave alone", async ({ page }) => {
  await generate(page);
  const first = await previewLeave(page, "E27", "2026-12-15");
  const firstCoverage = first.getByRole("table", { name: "Affected responsibilities" });
  const csName = "Cloudberry Goods · Customer support";
  const cs = firstCoverage.getByRole("row").filter({ hasText: csName });
  await expect(cs).toContainText("3/2");
  await expect(cs).toContainText("2/2");
  await expect(first.getByTestId("preview-missing")).toHaveText("0 → 1 missing slots");
  await first.getByRole("button", { name: "Record change only" }).click();
  await expect(page.getByText("Change recorded in a new draft.")).toBeVisible();
  await expect(page.getByTestId("missing-headcount")).toHaveText("1");
  await expect(page.getByRole("button", { name: "Publish draft", exact: true })).toBeDisabled();

  const second = await previewLeave(page, "E28", "2026-12-15");
  const secondCoverage = second.getByRole("table", { name: "Affected responsibilities" });
  await expect(secondCoverage.getByRole("row").filter({ hasText: csName })).toContainText("1/2");
  await expect(second.getByText("No safe backup. Review authorized staffing for this responsibility.")).toBeVisible();
  await expect(second.getByTestId("preview-missing")).toHaveText("1 → 2 missing slots");
});

test("T33 previews a client minimum change from a coverage cell and preserves the published baseline", async ({ page }) => {
  await generate(page);
  await publish(page);
  const before = await roster(page, "published");
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Brand", exact: true }).click();
  await page.getByLabel("Brand filter").selectOption("B21");
  await page.getByTestId("coverage-B21-CS-2026-12-16").click();
  await page.getByRole("button", { name: "Preview requirement change", exact: true }).click();
  const panel = page.getByRole("region", { name: "Change preview" });
  await expect(panel.getByLabel("Brand process", { exact: true })).toHaveValue("B21-CS");
  await panel.getByLabel("Minimum staff", { exact: true }).fill("2");
  await panel.getByRole("button", { name: "Preview impact" }).click();
  const affected = panel.getByRole("table", { name: "Affected responsibilities" });
  await expect(affected).toContainText("1/1");
  await expect(affected).toContainText("1/2");
  await expect(panel.getByRole("checkbox", { name: "Veda Reddy for Olive & Oak · Customer support" })).toBeChecked();
  await panel.getByRole("button", { name: "Save change and selected backups" }).click();
  await expect(page.getByText("Change and selected backups saved to a new draft.")).toBeVisible();
  await expect(page.getByTestId("missing-headcount")).toHaveText("0");
  const draft = await roster(page);
  const published = await roster(page, "published");
  expect(draft.config.overrides).toContainEqual(expect.objectContaining({ date: "2026-12-16", brandProcessId: "B21-CS", minimum: 2 }));
  expect(draft.plan?.entries.filter(row => row.date !== "2026-12-16" || row.employeeId !== "E22"))
    .toEqual(before.plan?.entries.filter(row => row.date !== "2026-12-16" || row.employeeId !== "E22"));
  expect(published.plan).toEqual(before.plan);
  expect(published.config).toEqual(before.config);
  await page.getByRole("button", { name: "Live operations", exact: true }).click();
  await expect(page.getByTestId("missing-headcount")).toHaveText("1");
  await page.getByLabel("Roster state").getByRole("button", { name: "Draft", exact: true }).click();
  await publish(page);
  expect((await roster(page, "live")).report?.metrics.missingHeadcount).toBe(0);
});

test("T32 schedules permanent primary work for a second brand and previews both affected duties", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Generate roster", exact: true })).toBeEnabled();
  await page.getByRole("navigation").getByRole("button", { name: "Clients", exact: true }).click();
  await page.getByRole("button", { name: "Allocations", exact: true }).click();
  const form = page.getByRole("form", { name: "Add allocation", exact: true });
  await form.getByLabel("Employee", { exact: true }).selectOption("E21");
  await form.getByLabel("Brand process", { exact: true }).selectOption("B22-CS");
  await form.getByRole("button", { name: "Add allocation", exact: true }).click();
  await expect(page.getByText("Record added.")).toBeVisible();

  await page.getByRole("navigation").getByRole("button", { name: "Roster", exact: true }).click();
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
  await page.getByTestId("employee-E21-2026-12-16").click();
  const details = page.getByRole("region", { name: "Roster cell details" });
  await expect(details).toContainText("Scheduled workload 80 / 100 units");
  await expect(details).toContainText("Olive & Oak · Customer support");
  await expect(details).toContainText("Pebble Studio · Customer support");
  await details.getByRole("button", { name: "Preview availability change" }).click();
  const panel = page.getByRole("region", { name: "Change preview" });
  await panel.getByRole("button", { name: "Preview impact" }).click();
  const affected = panel.getByRole("table", { name: "Affected responsibilities" });
  await expect(affected.locator("tbody tr")).toHaveCount(2);
  await expect(affected.getByRole("row").filter({ hasText: "Pebble Studio" })).toContainText("1/1");
  await expect(panel.getByTestId("preview-missing")).toHaveText("0 → 1 missing slots");
});

test("T25/T26 rejects unsafe and stale browser saves, cross-origin writes and foreign session access", async ({ page, browser, baseURL }) => {
  await generate(page);
  const panel = await previewLeave(page, "E01", "2026-12-16");
  const before = await roster(page);
  const requestBinding = { month, baseRunId: before.baseRunId, revision: before.revision };
  const change = { type: "AVAILABILITY", event: { id: "new", employeeId: "E01", startDate: "2026-12-16",
    endDateExclusive: "2026-12-17", type: "LEAVE", active: true } };
  const unsafe = await page.request.post("/api/workspace", { headers: { Origin: baseURL! }, data: {
    op: "commit", binding: requestBinding, change, selections: [{ employeeId: "E02", brandProcessId: "B01-CS", date: "2026-12-16" }],
  } });
  expect(unsafe.status()).toBe(422);
  expect(await unsafe.json()).toMatchObject({ code: "VALIDATION_FAILED" });
  expect((await roster(page)).revision).toBe(before.revision);
  const foreign = await browser.newContext();
  try {
    const response = await foreign.request.get(baseURL + "/api/workspace?month=" + month);
    expect(response.status()).toBe(404);
  } finally { await foreign.close(); }
  expect((await page.context().cookies()).find(cookie => cookie.name === "smartroster_workspace"))
    .toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
  const rejectedOrigin = await page.request.post("/api/workspace", { headers: { Origin: "https://other.example" },
    data: { op: "reset", revision: before.revision } });
  expect(rejectedOrigin.status()).toBe(403);
  const saved = await page.request.post("/api/workspace", { headers: { Origin: baseURL! }, data: {
    op: "master", revision: before.revision, change: { kind: "holiday", record: { date: "2027-02-02", label: "Revision check" } },
  } });
  expect(saved.ok()).toBe(true);
  await panel.getByRole("button", { name: "Save change and selected backups" }).click();
  await expect(panel.getByText("This preview is out of date. Reload before saving a change.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Record change only" })).toBeDisabled();
  const latest = await roster(page);
  expect(latest.baseRunId).toBe(before.baseRunId);
  expect(latest.config.availability.some(event => event.employeeId === "E01")).toBe(false);
  await panel.getByRole("button", { name: "Reload and review" }).click();
  await expect(panel.getByRole("button", { name: "Preview impact" })).toBeEnabled();
});

test("T20 requires a primary release reason and keeps the resulting shortage in a draft", async ({ page }) => {
  await generate(page);
  await page.getByTestId("employee-E21-2026-12-16").click();
  const details = page.getByRole("region", { name: "Roster cell details" });
  await details.getByRole("combobox", { name: "Edit roster day" }).selectOption("remove");
  await details.getByLabel("Assignment responsibility").selectOption("B21-CS");
  await details.getByRole("button", { name: "Save roster edit" }).click();
  await expect(details.getByRole("alert")).toContainText("A primary release requires an explicit reason");
  const before = await roster(page);
  await details.getByLabel("Assignment responsibility").selectOption("B21-CS");
  await details.getByLabel("Primary release reason").fill("Approved one-day transfer");
  await details.getByRole("button", { name: "Save roster edit" }).click();
  await expect(details.getByText("Draft edit saved.")).toBeVisible();
  const after = await roster(page);
  expect(after.revision).toBe(before.revision + 1);
  expect(after.plan?.releases).toContainEqual({
    employeeId: "E21", date: "2026-12-16", brandProcessId: "B21-CS", reason: "Approved one-day transfer",
  });
  await expect(page.getByTestId("missing-headcount")).toHaveText("1");
  await expect(page.getByRole("button", { name: "Publish draft", exact: true })).toBeDisabled();
});

test("T12/T33 displays a staffing bound when a new client requirement cannot be met", async ({ page }) => {
  await generate(page);
  await page.getByRole("button", { name: "Preview a change", exact: true }).click();
  const panel = page.getByRole("region", { name: "Change preview" });
  await panel.getByLabel("Change type").selectOption("coverage");
  await panel.getByLabel("Brand", { exact: true }).selectOption("B01");
  await panel.getByLabel("Brand process", { exact: true }).selectOption("B01-CS");
  await panel.getByLabel("Override date").fill("2026-12-16");
  await panel.getByLabel("Minimum staff").fill("4");
  await panel.getByRole("button", { name: "Preview impact" }).click();
  await expect(panel.getByTestId("preview-missing")).toHaveText("0 → 3 missing slots");
  await panel.getByRole("button", { name: "Record change only" }).click();
  await expect(page.getByTestId("missing-headcount")).toHaveText("3");
  await expect(page.getByRole("button", { name: "Publish draft", exact: true })).toBeDisabled();
  await expect(page.getByRole("region", { name: "Roster conflicts" }).getByText(/requires 4 employee slots.*at most 2 are possible/)).toBeVisible();
  await page.getByRole("button", { name: "Generate revision", exact: true }).click();
  await expect(page.getByText("Draft generated and validated.")).toBeVisible();
  await expect(page.getByTestId("missing-headcount")).toHaveText("2");
  expect((await roster(page)).selected?.outcome).toBe("PROVEN_INFEASIBLE");
});
