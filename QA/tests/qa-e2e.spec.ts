import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { RosterView } from "../../src/lib/contracts";
import { verifyPlanIndependently } from "./qa-independent-oracle";

const evidenceDir = "QA/evidence/regression";

async function getRosterApi(page: Page, month = "2026-12", mode = "draft"): Promise<RosterView> {
  const res = await page.request.get(`/api/workspace?month=${month}&mode=${mode}`);
  expect(res.ok()).toBe(true);
  return res.json();
}

test("QA-REG-01: verifies BUG-01..08 fixes, form preservation, 127.0.0.1 loopback, warning grouping & incomplete-context UX", async ({ page, browser, baseURL }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const apiErrors: { url: string; status: number }[] = [];
  const other4xx: string[] = [];

  page.on("console", msg => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", err => pageErrors.push(err.message));
  page.on("response", res => {
    if (res.status() >= 400) {
      if (res.url().includes("/api/workspace")) apiErrors.push({ url: res.url(), status: res.status() });
      else other4xx.push(`${res.status()}:${new URL(res.url()).pathname}`);
    }
  });

  // 1. Verify favicon returns HTTP 200 and zero console/page/API errors across all tabs
  await page.goto("/");
  await expect(page.getByText("32 employees · 25 brands · 4 pods")).toBeVisible();
  const fav = await page.request.get("/favicon.ico");
  expect(fav.status()).toBe(200);
  for (const tab of ["Team", "Clients", "Settings", "Roster"]) {
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: tab, exact: true }).click();
  }
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(apiErrors).toEqual([]);
  expect(other4xx).toEqual([]);

  // 2. BUG-03 FIX: Verify 127.0.0.1:3108 loopback works end-to-end in a fresh browser context, while cross-origin & wrong-port fail with 403
  const loopbackCtx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  try {
    const loopbackPage = await loopbackCtx.newPage();
    await loopbackPage.goto("http://127.0.0.1:3108/");
    await expect(loopbackPage.getByText("32 employees · 25 brands · 4 pods")).toBeVisible();
    await loopbackPage.getByRole("button", { name: "Generate roster", exact: true }).click();
    await expect(loopbackPage.getByTestId("staffing-fulfilled")).toHaveText("100%");
    await loopbackPage.getByLabel("Roster perspective").getByRole("button", { name: "Pod", exact: true }).click();
    await loopbackPage.getByTestId("employee-E01-2026-12-16").click();
    await expect(loopbackPage.getByRole("region", { name: "Roster cell details" })).toBeVisible();
    await loopbackPage.screenshot({ path: `${evidenceDir}/fix_bug03_127_loopback_ok.png`, fullPage: true });
    const badPort = await loopbackPage.request.post("http://127.0.0.1:3108/api/workspace", {
      headers: { Origin: "http://127.0.0.1:9999" },
      data: { op: "bootstrap" },
    });
    expect(badPort.status()).toBe(403);
  } finally {
    await loopbackCtx.close();
  }

  // 3. BUG-01 FIX: Invalid date range in Team -> Availability returns HTTP 400 (NOT 503) AND preserves entered form values
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Team", exact: true }).click();
  await page.getByRole("button", { name: "Availability", exact: true }).click();
  const availForm = page.getByRole("form", { name: "Add availability event" });
  await availForm.getByLabel("Employee", { exact: true }).selectOption("E02");
  await availForm.getByLabel("Starts", { exact: true }).fill("2026-12-16");
  await availForm.getByLabel("Ends before", { exact: true }).fill("2026-12-16");
  await availForm.getByLabel("Note", { exact: true }).fill("Preserved note after error");
  expect(consoleErrors).toEqual([]);
  const badAvailPromise = page.waitForResponse(r => r.url().includes("/api/workspace") && r.request().method() === "POST");
  await availForm.getByRole("button", { name: "Add availability event", exact: true }).click();
  const badAvailResp = await badAvailPromise;
  expect(badAvailResp.status()).toBe(400);
  expect((await badAvailResp.json()).code).toBe("INVALID_INPUT");
  // Wait a tick for Chromium's network resource 400 console log from the intentional BUG-01 test, then clear it
  await page.waitForTimeout(100);
  consoleErrors.length = 0;
  await expect(availForm.getByRole("alert")).toContainText("Availability end date must be after the start date.");
  // Entered form values must NOT be wiped on failure!
  await expect(availForm.getByLabel("Employee", { exact: true })).toHaveValue("E02");
  await expect(availForm.getByLabel("Starts", { exact: true })).toHaveValue("2026-12-16");
  await expect(availForm.getByLabel("Ends before", { exact: true })).toHaveValue("2026-12-16");
  await expect(availForm.getByLabel("Note", { exact: true })).toHaveValue("Preserved note after error");
  await page.screenshot({ path: `${evidenceDir}/fix_bug01_400_preserved_form.png`, fullPage: true });

  // 4. BUG-02 FIX: Brand & Process are read-only when editing an existing BrandProcess; end-dating works
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Clients", exact: true }).click();
  await page.getByRole("button", { name: "Brand processes", exact: true }).click();
  await page.getByRole("button", { name: /Juniper Parcel · Customer support/ }).click();
  const bpForm = page.getByRole("form", { name: "Edit brand process" });
  await expect(bpForm.getByLabel("Brand", { exact: true })).toBeDisabled();
  await expect(bpForm.getByLabel("Process", { exact: true })).toBeDisabled();
  await expect(bpForm.getByText(/Brand and process stay fixed on existing responsibilities/)).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/fix_bug02_readonly_brand_process.png`, fullPage: true });

  // 5. BUG-06 FIX: Creating a new Pod automatically opens it in Edit mode (preventing duplicate creation & enabling Pod lead)
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Team", exact: true }).click();
  await page.getByRole("button", { name: "Pods", exact: true }).click();
  const addPodForm = page.getByRole("form", { name: "Add pod" });
  await addPodForm.getByLabel("Name", { exact: true }).fill("Quality Pod");
  await addPodForm.getByRole("button", { name: "Add pod", exact: true }).click();
  await expect(page.getByText("Record added.")).toBeVisible();
  await expect(page.getByRole("form", { name: "Edit pod" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Quality Pod/ })).toHaveCount(1);
  await page.screenshot({ path: `${evidenceDir}/fix_bug06_created_record_selected.png`, fullPage: true });

  // 6. Generate Dec 2026 -> verify grouped warnings, BUG-07 ("All processes"), BUG-05 guidance, and Incomplete Context UX (Feb 2027)
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Roster", exact: true }).click();
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
  await expect(page.getByText("Draft generated and validated.")).toBeVisible();
  // Grouped warnings check
  await page.getByText(/167 warnings and preferences/).click();
  await expect(page.getByText(/135 · Backup coverage relied upon/)).toBeVisible();
  await expect(page.getByText(/32 · Provisional next-month guard reservations/)).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/fix_warn_grouped_december.png`, fullPage: true });

  // BUG-07 FIX: Process filter option says "All processes"
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Process", exact: true }).click();
  await expect(page.getByLabel("Process filter").locator("option", { hasText: "All processes" })).toHaveCount(1);
  await expect(page.getByLabel("Process filter").locator("option", { hasText: "All processs" })).toHaveCount(0);

  // BUG-05 guidance check in CellDetails
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Company", exact: true }).click();
  await page.getByTestId("employee-E01-2026-12-16").click();
  const details = page.getByRole("region", { name: "Roster cell details" });
  await details.getByRole("combobox", { name: "Edit roster day" }).selectOption("swap");
  await expect(details.getByText(/Moves an unlocked flexible off to another working day in the same week/)).toBeVisible();
  await details.getByRole("button", { name: "Close cell details" }).click();

  // Incomplete context handling in Feb 2027 without prior published Jan 2027
  await page.getByLabel("Planning month").fill("2027-02");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByText(/Draft generated with incomplete boundary context/)).toBeVisible();
  await expect(page.getByText("Draft generated and validated.")).toHaveCount(0);
  await expect(page.getByText(/Boundary context is incomplete: staffing coverage is computed/)).toBeVisible();
  await expect(page.getByText(/186 · Missing boundary context/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish draft", exact: true })).toBeDisabled();
  await page.screenshot({ path: `${evidenceDir}/fix_incomplete_context_feb2027.png`, fullPage: true });

  // Sequential Dec -> Jan -> Feb 2027 generation & publication (generating Feb incremented workspace revision, so refresh Dec revision first)
  await page.getByLabel("Planning month").fill("2026-12");
  await page.getByRole("button", { name: "Generate revision", exact: true }).click();
  await expect(page.getByText("Draft generated and validated.")).toBeVisible();
  await page.getByRole("button", { name: "Publish draft", exact: true }).click();
  await expect(page.getByText("Roster published. Its snapshot is now preserved.")).toBeVisible();
  await page.getByLabel("Planning month").fill("2027-01");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByText("Draft generated and validated.")).toBeVisible();
  await page.getByRole("button", { name: "Publish draft", exact: true }).click();
  await expect(page.getByText("Roster published. Its snapshot is now preserved.")).toBeVisible();
  await page.getByLabel("Planning month").fill("2027-02");
  await page.getByRole("button", { name: "Generate revision", exact: true }).click();
  await expect(page.getByText("Draft generated and validated.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish draft", exact: true })).toBeEnabled();
  await page.screenshot({ path: `${evidenceDir}/fix_sequential_feb2027_valid.png`, fullPage: true });

  // Security probes on baseURL
  const badOrigin = await page.request.post("/api/workspace", { headers: { Origin: "https://evil.example" }, data: { op: "bootstrap" } });
  expect(badOrigin.status()).toBe(403);
  const badPort = await page.request.post("/api/workspace", { headers: { Origin: baseURL!.replace("3108", "9999") }, data: { op: "bootstrap" } });
  expect(badPort.status()).toBe(403);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("QA-REG-E2E-14: Continuous 14-step December 2026 roster lifecycle in Chrome", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", msg => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  page.on("pageerror", err => pageErrors.push(err.message));

  // 1. Generate December 2026 roster
  await page.goto("/");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
  await expect(page.getByTestId("missing-headcount")).toHaveText("0");
  await page.screenshot({ path: `${evidenceDir}/lifecycle_01_generated.png`, fullPage: true });

  // 2. Independently verify coverage via standalone QA oracle
  const v1Draft = await getRosterApi(page, "2026-12", "draft");
  const oracle1 = verifyPlanIndependently(
    { ...v1Draft.config, month: "2026-12", asOfDate: v1Draft.asOfDate, guards: v1Draft.plan!.guards },
    v1Draft.plan!,
  );
  expect(oracle1.violations).toEqual([]);
  expect(oracle1.metrics).toMatchObject({ requiredHeadcount: 1211, fulfilledHeadcount: 1211, missingHeadcount: 0 });

  // 3. Publish roster as Published 1
  await page.getByRole("button", { name: "Publish draft", exact: true }).click();
  await expect(page.getByText("Roster published. Its snapshot is now preserved.")).toBeVisible();
  await expect(page.getByText("Published 1", { exact: true })).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/lifecycle_03_published1.png`, fullPage: true });
  const pub1Before = await getRosterApi(page, "2026-12", "published");

  // 4 & 5. Preview Aarav Rao (E01) unexpected leave on Dec 16 & verify all 3 affected responsibilities across Juniper Parcel and Cedar Loom
  await page.getByRole("button", { name: "Preview a change", exact: true }).click();
  const panel = page.getByRole("region", { name: "Change preview" });
  await panel.getByLabel("Employee", { exact: true }).selectOption("E01");
  await panel.getByLabel("Starts", { exact: true }).fill("2026-12-16");
  await panel.getByRole("button", { name: "Preview impact" }).click();
  await expect(panel.getByTestId("preview-missing")).toHaveText("0 → 3 missing slots");
  const affected = panel.getByRole("table", { name: "Affected responsibilities" });
  await expect(affected.locator("tbody tr")).toHaveCount(3);
  await expect(affected.getByRole("rowheader", { name: "Juniper Parcel · Customer support" })).toBeVisible();
  await expect(affected.getByRole("rowheader", { name: "Juniper Parcel · Non-delivery reports" })).toBeVisible();
  await expect(affected.getByRole("rowheader", { name: "Cedar Loom · Customer support" })).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/lifecycle_04_preview_e01_leave.png`, fullPage: true });

  // 6, 7, 8, 9. Apply eligible backups (Kabir Das + Nisha Sethi), verify gaps resolved, E01 on leave, 0 unrelated conflicts
  await panel.getByRole("button", { name: "Save change and selected backups" }).click();
  await expect(page.getByText("Change and selected backups saved to a new draft.")).toBeVisible();
  await expect(page.getByTestId("missing-headcount")).toHaveText("0");
  await expect(page.getByTestId("employee-E01-2026-12-16")).toHaveText("L");
  await expect(page.getByText("No mandatory conflicts for this roster.")).toBeVisible();
  const v2Draft = await getRosterApi(page, "2026-12", "draft");
  const oracle2 = verifyPlanIndependently(
    { ...v2Draft.config, month: "2026-12", asOfDate: v2Draft.asOfDate, guards: v2Draft.plan!.guards },
    v2Draft.plan!,
  );
  expect(oracle2.violations).toEqual([]);
  expect(v2Draft.plan?.entries.find(e => e.employeeId === "E01" && e.date === "2026-12-16")?.assignments).toEqual([]);
  await page.screenshot({ path: `${evidenceDir}/lifecycle_06_repaired_draft2.png`, fullPage: true });

  // 10. Publish repaired Draft 2 as Published 2
  await page.getByRole("button", { name: "Publish draft", exact: true }).click();
  await expect(page.getByText("Roster published. Its snapshot is now preserved.")).toBeVisible();
  await expect(page.getByText("Published 2", { exact: true })).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/lifecycle_10_published2.png`, fullPage: true });

  // 11. Verify original Published 1 snapshot remains unchanged
  await page.getByRole("button", { name: "Published snapshot", exact: true }).click();
  await page.getByLabel("Published version").selectOption("1");
  await expect(page.getByTestId("employee-E01-2026-12-16")).toHaveText("W");
  await expect(page.getByText("Published 1", { exact: true })).toBeVisible();
  const pub1After = await page.request.get("/api/workspace?month=2026-12&mode=published&version=1");
  expect((await pub1After.json()).plan).toEqual(pub1Before.plan);
  await page.screenshot({ path: `${evidenceDir}/lifecycle_11_published1_unchanged.png`, fullPage: true });

  // 12. Verify Live operations & current published (Version 2) reflect approved revision
  await page.getByRole("button", { name: "Live operations", exact: true }).click();
  await expect(page.getByTestId("missing-headcount")).toHaveText("0");
  await expect(page.getByTestId("employee-E01-2026-12-16")).toHaveText("L");
  await page.screenshot({ path: `${evidenceDir}/lifecycle_12_live_operations.png`, fullPage: true });

  // 13. Refresh the application and confirm persisted revision, leave, and assignments
  await page.reload();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
  await expect(page.getByTestId("employee-E01-2026-12-16")).toHaveText("L");
  await expect(page.getByText("Published 2", { exact: true })).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/lifecycle_13_after_refresh.png`, fullPage: true });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
