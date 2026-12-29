import { expect, expectNoAxeErrors, open, test } from "./fixtures";

const FAYOUM = "/bookings?trip=trp-fayoum-desert-escape";

test("the trip picker shows seats, and one trip ignores the date filter", async ({ page }) => {
  await open(page, "/bookings?range=today");
  await page.getByRole("button", { name: "All trips" }).click();
  await page.getByRole("button", { name: /^Fayoum Desert Escape/ }).click();
  await expect(page.getByText("64 booked of 70 seats")).toBeVisible();
  await expect(page.getByRole("button", { name: "All · 64" })).toBeVisible();
  await page.getByRole("button", { name: /^Payment overdue/ }).click();
  await expect(page.getByText("EGP 19,000 unpaid across these 4 bookings")).toBeVisible();
  await expectNoAxeErrors(page);
});

test("a bulk reminder keeps only the failed row selected", async ({ page }) => {
  await open(page, `${FAYOUM}&view=overdue`);
  await page.getByRole("checkbox", { name: "Select this page" }).click();
  const bar = page.getByRole("region", { name: "Selected rows" });
  await bar.getByRole("button", { name: "Send payment reminder" }).click();
  await page.getByRole("button", { name: "Send to 4 families" }).click();
  await expect(page.getByText("3 sent, 1 failed")).toBeVisible();
  await expect(bar).toContainText("1 selected");
});

test("bulk status offers only what every row allows, and needs a reason", async ({ page }) => {
  await open(page, "/bookings?status=held");
  await page.getByRole("checkbox", { name: "Select this page" }).click();
  await page.getByRole("button", { name: "Change status" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["End the hold"]);
  await page.getByRole("menuitem").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "End the hold" }).click();
  await expect(dialog.getByText("Write a reason")).toBeVisible();
  await expectNoAxeErrors(page);
  await dialog.getByRole("textbox", { name: "Reason" }).fill("The family asked us to");
  await dialog.getByRole("button", { name: "End the hold" }).click();
  await expect(page.getByText(/bookings? changed/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing matches" })).toBeVisible();

  await open(page, "/bookings?status=confirmed");
  await page.getByRole("checkbox", { name: "Select this page" }).click();
  await expect(page.getByRole("button", { name: "Change status" })).toHaveCount(0);
});
