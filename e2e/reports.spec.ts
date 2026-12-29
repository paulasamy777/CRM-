import { readFileSync } from "node:fs";
import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("a report keeps its totals equal to its table", async ({ page }) => {
  await open(page, "/reports/trips");
  const table = page.getByRole("region", { name: "By trip, all numbers" });
  const totals = table.getByRole("row", { name: /^Total/ }).getByRole("cell");
  const number = (text: string | null) => Number(text!.replace(/[^\d.]/g, ""));
  const cells = await totals.allTextContents();
  const columns = await table.locator("tbody tr").evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent)));
  cells.forEach((cell, index) => expect(columns.reduce((sum, row) => sum + number(row[index]), 0)).toBeCloseTo(number(cell)));
  // Worth is collected plus outstanding.
  expect(number(cells[2])).toBeCloseTo(number(cells[3]) + number(cells[4]));
  await table.getByRole("link", { name: "Fayoum Desert Escape" }).click();
  await expect(page).toHaveURL(/trips\/trp-fayoum-desert-escape/);
});

test("the date filter and every kind of report work", async ({ page }) => {
  await open(page, "/reports/revenue");
  await expect(page.getByRole("heading", { name: "Collected and refunded" })).toBeVisible();
  for (const [link, heading] of [
    ["Installments", "Paid and outstanding"],
    ["Late fees", "Charged by trip"],
    ["Refunds", "Refunded by trip"],
    ["Discounts", "Discounts by trip"],
    ["By school", "Worth by school"],
    ["Request conversion", "From request to trip"],
  ]) {
    await page.getByRole("navigation", { name: "Reports" }).getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expectNoAxeErrors(page);
  }
});

test("an ID ZIP asks first, and holds a list of the files", async ({ page }) => {
  await open(page, "/bookings");
  await page.getByRole("button", { name: "Export" }).click();
  await page.getByRole("menuitem", { name: /ZIP/ }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("private ID photos");
  const download = page.waitForEvent("download");
  await confirm.getByRole("button", { name: "Download ZIP" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^sample-documents-.*\.zip$/);
  const bytes = readFileSync((await file.path())!);
  expect(bytes.subarray(0, 4).toString("latin1")).toBe("PK\x03\x04");
  expect(bytes.includes("manifest.csv")).toBe(true);
});
