import { expect, expectFits, expectNoAxeErrors, open, test } from "./fixtures";

test.describe("signed out", () => {
  test.use({ role: null });

  test("asks to sign in, then returns to the page with its filters", async ({ page }) => {
    await open(page, "/bookings?view=overdue");
    await expect(page).toHaveURL("/sign-in?next=%2Fbookings%3Fview%3Doverdue");
    await expectNoAxeErrors(page);

    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByText("Enter your password")).toBeVisible();

    await page.getByLabel("Email").fill("staff@example.com");
    await page.getByLabel("Password").fill("wrong");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "not right" })).toBeVisible();
    await expect(page.getByLabel("Password")).toHaveValue("");

    await page.getByLabel("Password").fill("tripit-demo");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/bookings?view=overdue");
  });

  test("never sends anyone to another site", async ({ page }) => {
    await open(page, "/sign-in?next=//evil.example");
    await page.getByRole("button", { name: "Admin" }).click();
    await expect(page).toHaveURL("/today");
  });

  test("fits on a small phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, "/sign-in");
    await expectFits(page);
  });
});

test("signs out", async ({ page }) => {
  await open(page, "/today");
  await page.getByRole("button", { name: /^Account: Mariam Adel/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  await page.goto("/bookings");
  await expect(page).toHaveURL("/sign-in?next=%2Fbookings");
});

test("a session that ends goes to sign-in once", async ({ page, context }) => {
  await open(page, "/schools");
  await context.clearCookies();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("farida");
  await expect(page).toHaveURL("/sign-in?next=%2Fschools");
});
