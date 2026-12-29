import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("the inbox opens the closest reply first and filters by stage", async ({ page }) => {
  await open(page, "/requests");
  await expect(page.getByRole("table").locator("tbody tr").first()).toContainText("Riverside International School");
  await page.getByRole("button", { name: "Lost · 2" }).click();
  await expect(page.getByText("The price was above their budget")).toBeVisible();
  await page.getByRole("button", { name: "Open next request" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Riverside International School" })).toBeVisible();
});

test("a quote is checked, previewed and sent", async ({ page }) => {
  await open(page, "/requests/req-1");
  const panel = page.getByRole("region", { name: "Quote" });
  await panel.getByLabel("Price per student").fill("14,500");
  await expect(panel.getByText("EGP 870,000")).toBeVisible();
  await panel.getByRole("button", { name: "Change amounts and dates" }).click();
  await panel.getByLabel("Deposit").fill("5,000");
  await panel.getByRole("button", { name: "Preview" }).click();
  await expect(panel.getByText(/The plan is EGP [\d,]+ (more|less) than the price/)).toBeVisible();
  await panel.getByLabel("Payment plan").selectOption("2");
  await panel.getByRole("button", { name: "Open day 1" }).click();
  await page.getByRole("dialog").getByLabel("Title").fill("The road to Wadi El Rayan");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();

  // Leaving now would lose the changes.
  await page.getByRole("link", { name: "Requests", exact: true }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Stay" }).click();

  await panel.getByRole("button", { name: "Send quote" }).click();
  const preview = page.getByRole("dialog", { name: "What the school will see" });
  await expect(preview.getByText("Day 1: The road to Wadi El Rayan")).toBeVisible();
  await expectNoAxeErrors(page);
  await preview.getByRole("button", { name: "Send to Rania" }).click();
  await expect(panel.getByText("Waiting for the school")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Copy link" })).toBeVisible();
  await page.getByRole("button", { name: /^Show history/ }).click();
  await expect(page.getByText(/^Quote version 1 sent/)).toBeVisible();
});

test("a lost request keeps its reason", async ({ page }) => {
  await open(page, "/requests/req-5");
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Mark as lost" }).click();
  await page.getByRole("button", { name: "They chose another company" }).click();
  await page.getByRole("button", { name: "Mark as lost" }).click();
  await expect(page.getByText("They chose another company").first()).toBeVisible();
});

test("a lead is added by hand", async ({ page }) => {
  await open(page, "/requests?new=1");
  const form = page.getByRole("dialog", { name: "New lead" });
  await form.getByRole("button", { name: "Add lead" }).click();
  await expect(form.getByText("Write the school's name")).toBeVisible();
  await expectNoAxeErrors(page);
  await form.getByLabel("School", { exact: true }).fill("Maple School");
  await form.getByLabel("Contact name").fill("Nour Samy");
  await form.getByLabel("Mobile").fill("0100 000 0999");
  await form.getByLabel("Destination").fill("Dahab");
  await form.getByLabel("Month").fill(`${new Date().getFullYear() + 1}-10`);
  await form.getByLabel("Students").fill("25");
  await form.getByRole("button", { name: "Add lead" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Maple School" })).toBeVisible();
});

test("an approved quote becomes a draft trip", async ({ page }) => {
  await open(page, "/requests/req-8");
  await page.getByRole("button", { name: "Convert to trip" }).click();
  const dialog = page.getByRole("dialog", { name: "Convert to trip" });
  await dialog.getByLabel("First day").fill(`${new Date().getFullYear() + 1}-04-10`);
  await expect(dialog.getByLabel("Last day")).toHaveValue(/-04-11$/);
  await dialog.getByRole("button", { name: "Create draft trip" }).click();
  await expect(page).toHaveURL(/\/trips\/trp-new-/);
});
