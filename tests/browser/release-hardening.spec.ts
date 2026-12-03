import { expect, test } from "@playwright/test";
import { createDemoInput } from "../../src/demo/seed";
import { connectDatabase } from "../../src/lib/db";
import { createWorkspace } from "../../src/services/workspace";

test("a ranked monthly preview yields to an independent workspace read", async ({ page, browser, baseURL }) => {
  const input = createDemoInput();
  for (const person of input.employees.slice(1, 15)) {
    for (const duty of ["B01-CS", "B01-NDR"]) {
      if (input.allocations.some(a => a.employeeId === person.id && a.brandProcessId === duty)) continue;
      input.allocations.push({ id: person.id + duty, employeeId: person.id, brandProcessId: duty,
        validFrom: "2026-11-25", type: "BACKUP", cost: 5 });
    }
  }
  const db = connectDatabase(process.env.BROWSER_DATABASE_URL!);
  const second = await browser.newContext({ baseURL });
  try {
    const workspace = await createWorkspace(db, input);
    await page.context().addCookies([{ name: "smartroster_workspace", value: workspace.token, url: baseURL! }]);
    const other = await second.newPage();
    await other.goto("/");
    await other.getByRole("button", { name: "Generate roster", exact: true }).click();
    await expect(other.getByTestId("staffing-fulfilled")).toHaveText("100%");
    await page.goto("/");
    await page.getByRole("button", { name: "Generate roster", exact: true }).click();
    await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
    await page.getByRole("button", { name: "Preview a change", exact: true }).click();
    const panel = page.getByRole("region", { name: "Change preview" });
    await panel.getByLabel("Employee", { exact: true }).selectOption("E01");
    await panel.getByLabel("Availability type").selectOption("COMP_OFF");
    await panel.getByLabel("Starts").fill("2026-12-01");
    await panel.getByLabel("Ends before").fill("2027-01-01");
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      const sent = page.waitForRequest(r => r.method() === "POST" && r.postDataJSON()?.op === "preview");
      const preview = page.waitForResponse(r => r.request().method() === "POST" && r.request().postDataJSON()?.op === "preview")
        .then(async r => ({ status: r.status(), body: await r.json(), ms: performance.now() - start }));
      await panel.getByRole("button", { name: "Preview impact", exact: true }).click();
      await sent;
      const readStart = performance.now();
      const read = await second.request.get("/api/workspace?month=2026-12");
      expect(read.status()).toBe(200);
      expect((await read.json()).report.publishable).toBe(true);
      const readEnd = performance.now();
      const result = await preview;
      expect(result.status).toBe(200);
      expect(result.body.search.limited).toBe(true);
      expect(result.body.candidateMetrics.missingHeadcount).toBe(59);
      await expect(panel.getByText(/Recommendation limit reached/)).toBeVisible();
      console.log(JSON.stringify({ previewMs: Math.round(result.ms), readMs: Math.round(readEnd - readStart), search: result.body.search }));
      expect(readEnd - start).toBeLessThan(result.ms);
      expect(readEnd - readStart).toBeLessThan(1000);
      expect(result.ms).toBeLessThan(2000);
    }
  } finally {
    await second.close();
    await db.$disconnect();
  }
});

test("expired browser session recovers into a fresh workspace and duplicate Add cannot preview", async ({ page, baseURL }) => {
  const db = connectDatabase(process.env.BROWSER_DATABASE_URL!);
  try {
    const expired = await createWorkspace(db);
    await db.workspace.update({ where: { id: expired.id }, data: { createdAt: new Date(Date.now() - 15 * 86400000) } });
    await page.context().addCookies([{ name: "smartroster_workspace", value: expired.token, url: baseURL! }]);
    await page.goto("/");
    await page.getByRole("button", { name: "Generate roster", exact: true }).click();
    await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
    expect((await page.context().cookies()).find(c => c.name === "smartroster_workspace")?.value).not.toBe(expired.token);
    await page.getByRole("navigation").getByRole("button", { name: "Clients", exact: true }).click();
    await page.getByRole("button", { name: "Date overrides", exact: true }).click();
    const form = page.getByRole("form", { name: "Add date override" });
    await form.getByLabel("Brand", { exact: true }).selectOption("B21");
    await form.getByLabel("Brand process", { exact: true }).selectOption("B21-CS");
    await form.getByLabel("Override date").fill("2026-12-15");
    await form.getByLabel("Minimum staff").fill("3");
    await form.getByRole("button", { name: "Preview roster impact" }).click();
    await expect(form.getByRole("alert")).toContainText(/already exists/);
    await expect(form.getByTestId("calendar-preview-missing")).toHaveCount(0);
    await form.getByRole("button", { name: "Add date override", exact: true }).click();
    await expect(form.getByRole("alert")).toContainText(/already exists/);
  } finally { await db.$disconnect(); }
});

test("a failed workspace bootstrap stays visible across navigation and can be retried", async ({ page }) => {
  await page.route("**/api/workspace", route => route.fulfill({
    status: 503, json: { code: "UNAVAILABLE", message: "PostgreSQL is temporarily unavailable." },
  }), { times: 1 });

  await page.goto("/");
  const error = page.getByRole("alert").filter({ hasText: "PostgreSQL is temporarily unavailable." });
  await expect(error).toBeVisible();
  await expect(page.getByText("Loading roster…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Generate roster", exact: true })).toBeDisabled();
  for (const name of ["Team", "Clients", "Settings"]) {
    await page.getByRole("navigation").getByRole("button", { name, exact: true }).click();
    await expect(error).toBeVisible();
    await expect(page.getByText("Loading configuration…")).toHaveCount(0);
  }

  await error.getByRole("button", { name: "Reload data" }).click();
  await expect(error).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Holidays", exact: true })).toBeVisible();
  await page.getByRole("navigation").getByRole("button", { name: "Roster", exact: true }).click();
  await expect(page.getByText("32 employees · 25 brands · 4 pods")).toBeVisible();
  await expect(page.getByRole("button", { name: "Generate roster", exact: true })).toBeEnabled();
});
