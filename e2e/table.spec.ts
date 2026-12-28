import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("views, search, filters and sorting live in the URL", async ({ page }) => {
  await open(page, "/bookings");
  const table = page.getByRole("table", { name: "Bookings" });
  const names = () => table.locator("tbody tr td:first-child a").allTextContents();

  await page.getByRole("button", { name: /^Payment overdue/ }).click();
  await expect(page).toHaveURL(/view=overdue/);
  await expect(table.locator("tbody tr")).toHaveCount(4);

  await table.getByRole("button", { name: "Student" }).click();
  await expect(page).toHaveURL(/sort=-name/);
  await expect(table.getByRole("columnheader", { name: "Student" })).toHaveAttribute("aria-sort", "descending");
  await expect.poll(names).toEqual(["Omar Khaled", "Jana Sherif", "Hana Tarek", "Farida Ali"]);

  await page.getByRole("searchbox").fill("jana");
  await expect.poll(names).toEqual(["Jana Sherif"]);
  await page.reload();
  await expect.poll(names).toEqual(["Jana Sherif"]);
  await expect(page.getByRole("searchbox")).toHaveValue("jana");

  await page.getByRole("button", { name: "Clear search" }).click();
  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByRole("checkbox", { name: "Rejected" }).click();
  await expect.poll(names).toEqual(["Farida Ali"]);
  await expectNoAxeErrors(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /ID: Rejected/ }).click();
  await expect(table.locator("tbody tr")).toHaveCount(4);
});

test("pages move through the list, and a new search starts at page 1", async ({ page }) => {
  await open(page, "/bookings");
  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages).toContainText(/1–50 of \d+/);
  await pages.getByRole("button", { name: "Next page" }).click();
  await expect(pages).toContainText(/51–100 of/);
  await expect(page).toHaveURL(/page=2/);
  await page.getByRole("searchbox").fill("farida");
  await expect(page).not.toHaveURL(/page=/);
  await expect(page.getByRole("link", { name: "Farida Ali" })).toBeVisible();
});

test("a phone scrolls the table, not the page, and keeps the name in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/bookings");
  const name = page.getByRole("link", { name: "Adam" }).first();
  const before = await name.boundingBox();
  await page.getByRole("table").evaluate((table) => table.parentElement!.scrollBy(300, 0));
  expect((await name.boundingBox())?.x).toBe(before?.x);
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByRole("dialog", { name: "Filter" })).toBeVisible();
  await expectNoAxeErrors(page);
});

test.describe("states", () => {
  test.use({ allowedErrors: [/500/] });
  test("empty, failed and no match each say what to do", async ({ page }) => {
    await open(page, "/bookings?mock=empty");
    await expect(page.getByRole("heading", { name: "No bookings here" })).toBeVisible();
    await open(page, "/bookings?q=zzzz");
    await page.getByRole("button", { name: "Clear search and filters" }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await open(page, "/bookings?mock=error");
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await open(page, "/bookings?mock=forbidden");
    await expect(page.getByRole("heading", { name: "You do not have access to this" })).toBeVisible();
  });
});
