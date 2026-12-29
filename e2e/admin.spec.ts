import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("someone is invited with a trip, and access is taken away and given back", async ({ page }) => {
  await open(page, "/team");
  await page.getByRole("button", { name: "Invite someone" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  await expect(dialog.getByText("Pick a role", { exact: true }).last()).toBeVisible();
  await dialog.getByLabel("Name").fill("Test Person");
  await dialog.getByLabel("Email").fill("person@example.com");
  await dialog.getByLabel("Role").selectOption("Trip manager");
  await dialog.getByRole("checkbox", { name: "Fayoum Desert Escape" }).click();
  await expectNoAxeErrors(page);
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  const row = page.getByRole("list", { name: "Team" }).getByRole("listitem").filter({ hasText: "person@example.com" });
  await expect(row).toContainText("Fayoum Desert Escape");
  await expect(row).toContainText("Invited");

  await row.getByRole("button", { name: "Actions for Test Person" }).click();
  await page.getByRole("menuitem", { name: "Take away access" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Take away access" }).click();
  await expect(row).toContainText("Not active");
  await row.getByRole("button", { name: "Actions for Test Person" }).click();
  await page.getByRole("menuitem", { name: "Give access back" }).click();
  await expect(row).toContainText("Invited");
});

test("nobody can take away their own access", async ({ page }) => {
  await open(page, "/team");
  await page.getByRole("button", { name: "Actions for Mariam Adel" }).click();
  await expect(page.getByRole("menuitem", { name: /Take away access/ })).toBeDisabled();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await page.getByRole("dialog").getByLabel("Role").selectOption("Staff");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog").getByText("You cannot take away your own Admin role.")).toBeVisible();
});

test("a permission brings what it needs, and saving says who it affects", async ({ page }) => {
  await open(page, "/roles?role=role-manager");
  const payments = page.getByRole("group", { name: "Payments" });
  await payments.getByRole("checkbox", { name: "Record" }).click();
  await expect(payments.getByRole("checkbox", { name: "See" })).toBeChecked();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Change what 2 people can do?");
  await confirm.getByRole("button", { name: "Save role" }).click();
  await expect(confirm).toBeHidden();
  await expect(payments.getByRole("checkbox", { name: "Record" })).toBeChecked();

  await page.getByRole("link", { name: "Audit", exact: true }).click();
  await expect(page.getByRole("row", { name: /Trip manager.*Turned on.*Payments: record/ })).toBeVisible();
});

test("Admin keeps role management, and only an empty role can be deleted", async ({ page }) => {
  await open(page, "/roles");
  await expect(page.getByRole("group", { name: "Roles" }).getByRole("checkbox")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Delete role" })).toBeHidden();
  await page.getByRole("button", { name: "Add role" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Photographer");
  await page.getByRole("dialog").getByLabel("Start from").selectOption("A copy of Trip manager");
  await page.getByRole("dialog").getByRole("button", { name: "Add role" }).click();
  await expect(page.getByRole("heading", { name: "Photographer" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Trip-day app" }).getByRole("checkbox")).toBeChecked();
  await page.getByRole("button", { name: "Delete role" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete role" }).click();
  await expect(page.getByRole("heading", { name: "Photographer" })).toBeHidden();
});

test("a long role name wraps on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/roles");
  await page.getByRole("button", { name: "Add role" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Photographer".repeat(12));
  await page.getByRole("dialog").getByRole("button", { name: "Add role" }).click();
  await expect(page.getByRole("heading", { name: /^Photographer/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("the audit log filters to one record", async ({ page }) => {
  await open(page, "/audit");
  await page.getByRole("button", { name: "Only this record: Hany Rushdy" }).click();
  await expect(page).toHaveURL(/record=usr-hany/);
  await expect(page.getByRole("button", { name: "Only Hany Rushdy" })).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(2);
});
