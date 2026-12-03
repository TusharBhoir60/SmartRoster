import { expect, test } from "@playwright/test";

test("T28 renders all five views from the stored roster and switches months", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("32 employees · 25 brands · 4 pods")).toBeVisible();
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
  await expect(page.getByTestId("roster-matrix").locator("tbody tr")).toHaveCount(32);
  await expect(page.getByTestId("employee-E01-2026-12-06")).toHaveText("WO");

  const perspectives = page.getByLabel("Roster perspective");
  await perspectives.getByRole("button", { name: "Pod", exact: true }).click();
  await page.getByLabel("Pod filter").selectOption("P1");
  await expect(page.getByText("North · Lead: Aarav Rao")).toBeVisible();
  await expect(page.getByTestId("roster-matrix").locator("tbody tr:not(.matrix-group)")).toHaveCount(8);

  await perspectives.getByRole("button", { name: "Brand", exact: true }).click();
  await page.getByLabel("Brand filter").selectOption("B21");
  await expect(page.getByTestId("coverage-B21-CS-2026-12-15")).toHaveText("2/2");
  await expect(page.getByTestId("coverage-B21-CS-2026-12-06")).toHaveText("Closed");

  await perspectives.getByRole("button", { name: "Process", exact: true }).click();
  await page.getByLabel("Process filter").selectOption("ACC");
  await expect(page.getByTestId("roster-matrix").locator("tbody tr:not(.matrix-group)")).toHaveCount(4);
  await expect(page.getByTestId("coverage-B24-ACC-2026-12-15")).toHaveText("1/1");

  await perspectives.getByRole("button", { name: "Employee", exact: true }).click();
  await page.getByLabel("Employee filter").selectOption("E25");
  await expect(page.getByTestId("employee-E25-2026-12-09")).toHaveText("L");
  await expect(page.getByTestId("employee-E25-2026-12-25")).toHaveText("H");

  await page.getByLabel("Planning month").fill("2027-01");
  await expect(page.getByRole("heading", { name: "No roster for this month" })).toBeVisible();
  await page.getByLabel("Planning month").fill("2026-12");
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
  await page.reload();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
});

test("T20/T29 edits master records, schedules and authorized duties and displays a persisted requirement gap", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Generate roster", exact: true })).toBeEnabled();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("button", { name: "Team", exact: true }).click();
  await page.getByRole("button", { name: "Pods", exact: true }).click();
  const podForm = page.getByRole("form", { name: "Add pod" });
  await podForm.getByLabel("Name", { exact: true }).fill("Quality Lab");
  await podForm.getByRole("button", { name: "Add pod", exact: true }).click();
  await expect(page.getByText("Record added.")).toBeVisible();

  await page.getByRole("button", { name: "Employees", exact: true }).click();
  const form = page.getByRole("form", { name: "Add employee", exact: true });
  await form.getByLabel("Name", { exact: true }).fill("Mina Demo");
  await form.getByLabel("Pod", { exact: true }).selectOption({ label: "Quality Lab" });
  await form.getByLabel("Employment starts").fill("2026-12-14");
  await form.getByLabel("Employment ends before").fill("2026-12-21");
  await form.getByLabel("Maximum consecutive work days").fill("14");
  await form.getByRole("button", { name: "Add employee", exact: true }).click();
  await expect(page.getByText("Record added.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Mina Demo.*Quality Lab/ })).toBeVisible();

  await navigation.getByRole("button", { name: "Roster", exact: true }).click();
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByTestId("roster-matrix").locator("tbody tr")).toHaveCount(33);
  await page.getByRole("button", { name: /Mina Demo, Dec 14, 2026: Weekly off/ }).click();
  const details = page.getByRole("region", { name: "Roster cell details" });
  await details.getByRole("combobox", { name: "Edit roster day" }).selectOption("swap");
  await details.getByLabel("Other date in the same week").fill("2026-12-15");
  await details.getByRole("button", { name: "Save roster edit" }).click();
  await expect(details.getByText("Draft edit saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Mina Demo, Dec 15, 2026: Weekly off/ })).toBeVisible();

  await page.getByTestId("employee-E05-2026-12-18").click();
  await details.getByLabel("Assignment responsibility").selectOption("B01-CS");
  await details.getByRole("button", { name: "Save roster edit" }).click();
  await expect(details.getByText(/Juniper Parcel · Customer support/)).toBeVisible();
  await expect(details.getByText(/Backup · 25 units · Locked/)).toBeVisible();

  await navigation.getByRole("button", { name: "Clients", exact: true }).click();
  await page.getByRole("button", { name: "Date overrides", exact: true }).click();
  const override = page.getByRole("form", { name: "Add date override" });
  await override.getByLabel("Brand", { exact: true }).selectOption("B21");
  await override.getByLabel("Brand process", { exact: true }).selectOption("B21-CS");
  await override.getByLabel("Override date").fill("2026-12-16");
  await override.getByLabel("Minimum staff").fill("2");
  await override.getByRole("button", { name: "Add date override", exact: true }).click();
  await expect(page.getByText("Record added.")).toBeVisible();
  await navigation.getByRole("button", { name: "Roster", exact: true }).click();
  await expect(page.getByTestId("missing-headcount")).toHaveText("1");
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Brand", exact: true }).click();
  await page.getByLabel("Brand filter").selectOption("B21");
  await expect(page.getByTestId("coverage-B21-CS-2026-12-16")).toHaveText("1/2");
  await page.reload();
  await expect(page.getByTestId("missing-headcount")).toHaveText("1");
});
