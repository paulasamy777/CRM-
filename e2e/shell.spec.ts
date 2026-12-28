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

test.describe("an unknown address", () => {
  test.use({ allowedErrors: [/404/] });
  test("keeps the navigation and offers a way back", async ({ page }) => {
    await open(page, "/nothing-here");
    await expect(page.getByRole("heading", { name: "We could not find this page" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await page.getByRole("link", { name: "Go to Today" }).click();
    await expect(page).toHaveURL("/today");
  });
});

test("the command menu finds a booking and opens pages from the keyboard", async ({ page }) => {
  await open(page, "/today");
  await page.keyboard.press("Control+k");
  const menu = page.getByRole("dialog", { name: "Search or jump to" });
  const box = menu.getByRole("combobox");
  await expect(box).toBeFocused();
  await expectNoAxeErrors(page);
  await box.fill("TP-10452");
  await expect(menu.getByRole("option", { name: /Farida Ali/ })).toBeVisible();
  await box.fill("ID rev");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/id-review");
  await expect(menu).toBeHidden();

  await page.keyboard.press("g");
  await page.keyboard.press("b");
  await expect(page).toHaveURL("/bookings");
});
