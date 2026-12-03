import { expect, test } from "@playwright/test";
import { connectDatabase } from "../../src/lib/db";
import { createWorkspace } from "../../src/services/workspace";
import { allocation, tiny } from "../fixtures/tiny";

test("EA-01 editing a holiday or date override moves the original record", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");

  await page.getByRole("navigation").getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /December demo holiday/ }).click();
  const holiday = page.getByRole("form", { name: "Edit holiday" });
  await holiday.getByLabel("Holiday date").fill("2026-12-24");
  await holiday.getByRole("button", { name: "Preview roster impact" }).click();
  await expect(holiday.getByTestId("calendar-preview-missing")).toHaveText(/^0 → [1-9][0-9]* missing slots$/);
  const slots = (await holiday.getByTestId("calendar-preview-missing").textContent())?.match(/→ (\d+)/)?.[1];
  await holiday.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: /December demo holiday/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /December demo holiday.*2026-12-24/ })).toBeVisible();
  await page.getByRole("navigation").getByRole("button", { name: "Roster", exact: true }).click();
  await expect(page.getByTestId("missing-headcount")).toHaveText(slots!);

  await page.getByRole("navigation").getByRole("button", { name: "Clients", exact: true }).click();
  await page.getByRole("button", { name: "Date overrides", exact: true }).click();
  await page.getByRole("button", { name: /Olive & Oak.*2026-12-15/ }).click();
  const override = page.getByRole("form", { name: "Edit date override" });
  await override.getByLabel("Override date").fill("2026-12-16");
  await override.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Olive & Oak.*2026-12-15/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Olive & Oak.*2026-12-16/ })).toBeVisible();

  await page.getByRole("navigation").getByRole("button", { name: "Roster", exact: true }).click();
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Brand", exact: true }).click();
  await page.getByLabel("Brand filter").selectOption("B02");
  await expect(page.getByTestId("coverage-B02-CS-2026-12-24")).toHaveText("Closed");
  await expect(page.getByTestId("coverage-B02-CS-2026-12-25")).toHaveText("0/1");
});

test("EA-03 checks edited backup selections as a group before allowing save", async ({ page, baseURL }) => {
  const input = tiny(["A", "B"], ["X", "Y", "Z"]);
  input.allocations = [allocation("A", "X", 40), allocation("A", "Y", 40), allocation("B", "Z", 40),
    allocation("B", "X", 40, "BACKUP"), allocation("B", "Y", 40, "BACKUP")];
  const db = connectDatabase(process.env.BROWSER_DATABASE_URL!);
  let token: string;
  try { ({ token } = await createWorkspace(db, input)); }
  finally { await db.$disconnect(); }
  await page.context().addCookies([{ name: "smartroster_workspace", value: token, url: baseURL!, httpOnly: true, secure: true, sameSite: "Lax" }]);

  await page.goto("/");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("100%");
  await page.getByRole("button", { name: "Preview a change", exact: true }).click();
  const panel = page.getByRole("region", { name: "Change preview" });
  await panel.getByLabel("Employee", { exact: true }).selectOption("A");
  await panel.getByLabel("Starts", { exact: true }).fill("2026-12-16");
  await panel.getByRole("button", { name: "Preview impact" }).click();
  const choices = panel.getByRole("checkbox", { name: /^B for/ });
  await expect(choices).toHaveCount(2);
  const save = panel.getByRole("button", { name: "Save change and selected backups" });
  await expect(save).toBeEnabled();
  for (const box of await choices.all()) await box.check();
  await expect(panel.getByText("The employee would exceed daily workload capacity.")).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(panel.getByRole("button", { name: "Record change only" })).toBeEnabled();
  await choices.first().uncheck();
  await expect(panel.getByTestId("reviewed-backup-missing")).toHaveText("1 missing slot after selected backups");
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByTestId("missing-headcount")).toHaveText("1");
});

test("EA-04 labels an empty month and disables publication", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("32 employees · 25 brands · 4 pods")).toBeVisible();
  await page.getByLabel("Planning month").fill("2026-10");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await expect(page.getByRole("button", { name: "Publish draft", exact: true })).toBeDisabled();
  await expect(page.getByText("No active roster scope", { exact: true })).toBeVisible();
  await expect(page.getByTestId("staffing-fulfilled")).toHaveText("N/A");
  await expect(page.getByText("Validated", { exact: true })).toHaveCount(0);
});

test("EA-05 shows the lead only on employment dates and preserves frozen leadership", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await page.getByRole("button", { name: "Publish draft", exact: true }).click();
  await expect(page.getByText("Roster published. Its snapshot is now preserved.")).toBeVisible();

  await page.getByRole("navigation").getByRole("button", { name: "Team", exact: true }).click();
  await page.getByRole("button", { name: /Aarav Rao.*Edit/ }).click();
  const form = page.getByRole("form", { name: "Edit employee" });
  await form.getByLabel("Employment ends before").fill("2026-12-17");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByText("Changes saved.")).toBeVisible();

  await page.getByRole("navigation").getByRole("button", { name: "Roster", exact: true }).click();
  await page.getByRole("button", { name: "Live operations", exact: true }).click();
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Pod", exact: true }).click();
  await page.getByLabel("Pod filter").selectOption("P1");
  await expect(page.getByRole("rowheader", { name: /North · Lead: Aarav Rao \(Dec 1–Dec 16\).*Unassigned \(Dec 17–Dec 31\)/ })).toBeVisible();

  await page.getByRole("button", { name: "Published snapshot", exact: true }).click();
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Pod", exact: true }).click();
  await page.getByLabel("Pod filter").selectOption("P1");
  await expect(page.getByRole("rowheader", { name: "North · Lead: Aarav Rao", exact: true })).toBeVisible();
  await page.getByLabel("Planning month").fill("2027-01");
  await page.getByRole("button", { name: "Generate roster", exact: true }).click();
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Pod", exact: true }).click();
  await page.getByLabel("Pod filter").selectOption("P1");
  await expect(page.getByRole("rowheader", { name: "North · Lead: Unassigned", exact: true })).toBeVisible();

  await page.getByRole("navigation").getByRole("button", { name: "Team", exact: true }).click();
  await page.getByRole("button", { name: "Pods", exact: true }).click();
  await page.getByRole("button", { name: /North.*Edit/ }).click();
  const pod = page.getByRole("form", { name: "Edit pod" });
  await pod.getByLabel("Pod lead").selectOption("E02");
  await pod.getByRole("button", { name: "Save changes" }).click();
  await expect(pod.getByText("Changes saved.")).toBeVisible();
  await page.getByRole("navigation").getByRole("button", { name: "Roster", exact: true }).click();
  await page.getByLabel("Roster perspective").getByRole("button", { name: "Pod", exact: true }).click();
  await page.getByLabel("Pod filter").selectOption("P1");
  await expect(page.getByRole("rowheader", { name: "North · Lead: Diya Shah", exact: true })).toBeVisible();
});
