import { expect, test, type Page } from "@playwright/test";

const PASSWORD = process.env.DEMO_PASSWORD ?? "a-demo-password";

async function signIn(page: Page, email: string, path: string) {
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a wrong password says so, and the right one opens the page that was asked for", async ({ page, context }) => {
  await page.goto("/roles");
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("The email or password is not right.")).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Roles", exact: true })).toBeVisible();
  const session = (await context.cookies()).find((cookie) => cookie.name === "__Host-tripit_session");
  expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
});

test("a role change is still there after a reload, reaches the person, and is in the audit log", async ({ page, browser }) => {
  await signIn(page, "admin@example.com", "/roles?role=role-staff");
  await page.getByRole("group", { name: "Audit log" }).getByRole("checkbox").click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Save role" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await page.reload();
  await expect(page.getByRole("group", { name: "Audit log" }).getByRole("checkbox")).toBeChecked();

  const staff = await (await browser.newContext()).newPage();
  await signIn(staff, "staff@example.com", "http://localhost:3100/audit");
  await expect(staff.getByRole("row", { name: /Staff.*Turned on.*Audit log: see/ })).toBeVisible();
  await staff.goto("http://localhost:3100/team");
  await expect(staff).toHaveURL(/no-access/);
});

test("access is taken away and given back, and the person is signed out", async ({ page, browser }) => {
  const manager = await (await browser.newContext()).newPage();
  await signIn(manager, "manager@example.com", "http://localhost:3100/today");
  await expect(manager).toHaveURL(/today/);

  await signIn(page, "admin@example.com", "/team");
  const row = page.getByRole("list", { name: "Team" }).getByRole("listitem").filter({ hasText: "Salma Nabil" });
  await row.getByRole("button", { name: "Actions for Salma Nabil" }).click();
  await page.getByRole("menuitem", { name: "Take away access" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Take away access" }).click();
  await expect(row).toContainText("Not active");
  await manager.goto("http://localhost:3100/trips");
  await expect(manager).toHaveURL(/sign-in/);
  await row.getByRole("button", { name: "Actions for Salma Nabil" }).click();
  await page.getByRole("menuitem", { name: "Give access back" }).click();
  await expect(row).toContainText("Active");
});

test("an invitation is refused while email is not set up, and an old link says so", async ({ page }) => {
  await signIn(page, "admin@example.com", "/team");
  await page.getByRole("button", { name: "Invite someone" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Test Person");
  await dialog.getByLabel("Email").fill("person@example.com");
  await dialog.getByLabel("Role").selectOption("Staff");
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  await expect(dialog.getByText("Email is not set up yet")).toBeVisible();

  await page.goto("/set-password#made-up");
  await page.getByLabel("New password", { exact: true }).fill("my-new-password");
  await page.getByLabel("New password again").fill("my-new-password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("This link has expired or was already used.")).toBeVisible();
});

test("the list is downloaded as Excel and PDF (DSH-45)", async ({ page }) => {
  await signIn(page, "admin@example.com", "/bookings");
  for (const name of [/Excel/, /PDF/]) {
    await page.getByRole("button", { name: "Export" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name }).click();
    expect((await download).suggestedFilename()).toMatch(/^tripit-bookings-.+\.(xlsx|pdf)$/);
  }
});
