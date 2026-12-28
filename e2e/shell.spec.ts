import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("the phone drawer opens, moves to a page and closes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/today");
  await page.getByRole("button", { name: "Open menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Menu" });
  await expect(drawer).toBeVisible();
  await expectNoAxeErrors(page);
  await drawer.getByRole("link", { name: "Bookings" }).click();
  await expect(page).toHaveURL("/bookings");
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "Bookings" })).toBeVisible();
});

test("the chosen theme stays after a reload, from the first paint", async ({ page }) => {
  await open(page, "/today");
  await page.getByRole("radio", { name: "Dark theme" }).click();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  const response = await page.reload();
  expect(await response?.text()).toContain('data-theme="dark"');
  await expect(page.getByRole("radio", { name: "Dark theme" })).toBeChecked();
  await expectNoAxeErrors(page);
  await page.getByRole("radio", { name: "System theme" }).click();
  await expect(html).not.toHaveAttribute("data-theme");
});
