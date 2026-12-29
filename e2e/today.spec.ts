import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("tasks lead to the work, and reminders show who gets them first", async ({ page }) => {
  await open(page, "/today");
  await expect(page.getByRole("heading", { level: 1, name: /, Mariam$/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Reply ?: Reply to Riverside/ })).toBeVisible();

  await page.getByRole("button", { name: /^Send reminders ?: Remind 4 families/ }).click();
  const dialog = page.getByRole("dialog", { name: "Send payment reminder" });
  await expect(dialog.getByRole("heading", { name: "Goes to 4 families" })).toBeVisible();
  await expect(dialog.getByText(/EGP [\d,]+ for .+ trip was due on /)).toBeVisible();
  await expect(dialog.getByRole("listitem").filter({ hasText: "for Farida Ali" })).toBeVisible();
  await expectNoAxeErrors(page);
  await dialog.getByRole("button", { name: "Send to 4 families" }).click();
  await expect(page.getByText("3 sent, 1 failed")).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test("a task can be ticked off, and Everyone shows more", async ({ page }) => {
  await open(page, "/today");
  const title = page.getByRole("heading", { name: /things need you/ });
  const count = async () => parseInt((await title.textContent()) ?? "", 10);
  const mine = await count();
  await page.getByRole("checkbox", { name: "Mark done: Confirm the camp permit" }).click();
  await expect.poll(count).toBe(mine - 1);
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByText("Confirm the camp permit")).toBeVisible();
  await page.getByRole("radio", { name: "Everyone" }).click();
  await expect.poll(count).toBeGreaterThan(mine - 1);
});

test("the numbers follow the date filter and every chart has a table", async ({ page }) => {
  await open(page, "/today?range=7d");
  const bookings = page.getByRole("link", { name: /^Bookings \d+$/ });
  const week = await bookings.textContent();
  await expect(page.getByText(/bookings, last 7 days/)).toBeVisible();
  await page.getByRole("button", { name: "Table of Bookings over time" }).click();
  await expect(page.getByRole("columnheader", { name: "Day" })).toBeVisible();
  await page.getByRole("button", { name: /^Last 7 days Remove/ }).click();
  await expect(bookings).not.toHaveText(week!);
  await expectNoAxeErrors(page);
});
