import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("views, search, filters and sorting live in the URL", async ({ page }) => {
  await open(page, "/bookings");
  const table = page.getByRole("table", { name: "Bookings" });
  const names = () => table.locator("tbody tr td a").allTextContents();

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

test("columns can be turned on, moved and resized, and stay that way", async ({ page }) => {
  await open(page, "/bookings");
  const headers = () => page.locator("th[data-column]").evaluateAll((cells) => cells.map((cell) => (cell as HTMLElement).dataset.column));
  await page.getByRole("button", { name: "Columns" }).click();
  await page.getByRole("checkbox", { name: "Parent phone" }).click();
  await page.getByRole("checkbox", { name: "Room" }).click();
  await expect.poll(headers).toEqual(["student", "payment", "due", "document", "permission", "phone"]);
  await expectNoAxeErrors(page);

  // From the keyboard: pick up Due, move it up once, drop it.
  await page.getByRole("dialog", { name: "Columns" }).getByRole("button", { name: "Move Due" }).focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(100);
  await page.keyboard.press("Space");
  await expect.poll(headers).toEqual(["student", "due", "payment", "document", "permission", "phone"]);
  await page.keyboard.press("Escape");

  // With the mouse, in the header.
  const from = (await page.getByRole("button", { name: "Move ID" }).boundingBox())!;
  const to = (await page.locator("th[data-column=due]").boundingBox())!;
  await page.mouse.move(from.x + 5, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(to.x + 10, from.y + 5, { steps: 8 });
  await page.mouse.up();
  await expect.poll(headers).toEqual(["student", "document", "due", "payment", "permission", "phone"]);

  const width = async () => Math.round((await page.locator("th[data-column=due]").boundingBox())!.width);
  const before = await width();
  await page.getByRole("separator", { name: "Width of Due" }).press("ArrowRight");
  await expect.poll(width).toBe(before + 16);

  await page.getByRole("button", { name: "Compact rows" }).click();
  await page.waitForTimeout(700);
  await page.reload();
  await expect.poll(headers).toEqual(["student", "document", "due", "payment", "permission", "phone"]);
  expect(await width()).toBe(before + 16);
  await expect(page.getByRole("button", { name: "Compact rows" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Columns" }).click();
  await page.getByRole("button", { name: "Reset to default" }).click();
  await expect.poll(headers).toEqual(["student", "payment", "due", "document", "permission", "room"]);
});

test("a view can be saved, opened, changed and deleted", async ({ page }) => {
  await open(page, "/bookings?payment=overdue&document=rejected");
  await page.getByRole("button", { name: "Save view" }).click();
  await page.getByLabel("Name").fill("Overdue, bad ID");
  await page.keyboard.press("Enter");
  const tab = page.getByRole("button", { name: "Overdue, bad ID", exact: true });
  await expect(tab).toHaveAttribute("aria-pressed", "true");

  const rows = page.getByRole("table").locator("tbody tr");
  await page.getByRole("button", { name: /^All( ·|$)/ }).click();
  await expect(rows).toHaveCount(50);
  await expect(page).toHaveURL("/bookings");
  await tab.click();
  await expect(rows).toHaveCount(1);

  await page.getByRole("button", { name: "Options for Overdue, bad ID" }).click();
  await page.getByRole("menuitem", { name: "Delete view" }).click();
  await page.getByRole("button", { name: "Delete view" }).click();
  await expect(tab).toHaveCount(0);
  await expect(rows).toHaveCount(50);
});

test("rows can be selected across pages, then all of them", async ({ page }) => {
  await open(page, "/bookings");
  const bar = page.getByRole("region", { name: "Selected rows" });
  await page.getByRole("checkbox", { name: "Select Adam Hassan" }).click();
  await expect(bar).toContainText("1 selected");
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByRole("navigation", { name: "Pages" })).toContainText("51–100");
  await expect(page.getByRole("link", { name: "Adam Hassan" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Select this page" }).click();
  await expect(bar).toContainText("51 selected");
  await expectNoAxeErrors(page);
  await bar.getByRole("button", { name: /^Select all \d+/ }).click();
  await expect(bar).toContainText(/All \d+ selected/);
  await bar.getByRole("button", { name: "Clear selection" }).click();
  await expect(bar).toHaveCount(0);
});

test("a cell is edited in place, and the export downloads", async ({ page }) => {
  await open(page, "/bookings?q=jana+sherif");
  await page.getByRole("button", { name: "Columns" }).click();
  await page.getByRole("checkbox", { name: "Food needs" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Edit food needs of Jana Sherif/ }).click();
  const box = page.getByRole("textbox", { name: "food needs of Jana Sherif" });
  await box.fill("Vegan");
  await box.press("Escape");
  await expect(page.getByRole("button", { name: /Vegetarian/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await box.fill("Vegan");
  await box.press("Enter");
  await expect(page.getByRole("button", { name: /^Vegan/ })).toBeVisible();

  await page.getByRole("button", { name: "Export" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Excel" }).click();
  expect((await download).suggestedFilename()).toMatch(/^sample-bookings-.*\.csv$/);
});

test("a long page draws only the rows near the screen", async ({ page }) => {
  await open(page, "/bookings?size=200");
  const rows = page.getByRole("table").locator("tbody tr:not([aria-hidden])");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeLessThan(80);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeGreaterThan(200 * 58);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(rows.last()).toBeInViewport();
  // Browsers round the row heights, so allow a pixel or two.
  expect(Math.abs((await page.evaluate(() => document.documentElement.scrollHeight)) - height)).toBeLessThan(4);
});

test("an empty list says that the date filter hides the rest", async ({ page }) => {
  await open(page, "/trips?range=2020-01-01..2020-01-02");
  await expect(page.getByText("Nothing in this period")).toBeVisible();
  await page.getByRole("button", { name: "Show all dates" }).click();
  await expect(page.getByRole("link", { name: /Sokhna Sea Days/ }).first()).toBeVisible();
});
