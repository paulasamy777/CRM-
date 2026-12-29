import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("an overdue installment is recorded from the list", async ({ page }) => {
  await open(page, "/payments");
  const rows = page.getByRole("table").locator("tbody tr");
  const before = await rows.count();
  await page.getByRole("button", { name: "Record payment" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Record payment" });
  await dialog.getByRole("button", { name: /^Record EGP/ }).click();
  await expect(page.getByText(/recorded for/)).toBeVisible();
  await expect(rows).toHaveCount(before - 1);
});

test("a receipt with another amount warns, and accepting pays the installment", async ({ page }) => {
  await open(page, "/payments/receipts");
  const row = page.getByRole("row").filter({ hasText: "EGP 200 less" });
  await row.getByRole("button", { name: /^Review the receipt/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("img", { name: "Receipt" })).toBeVisible();
  await expect(dialog.getByText(/If another amount arrived/)).toBeVisible();
  await expectNoAxeErrors(page);
  await dialog.getByRole("button", { name: "Reject" }).click();
  await page.getByRole("button", { name: "The amount is not the installment amount." }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reject", exact: true }).click();
  await expect(page.getByText("Receipt rejected")).toBeVisible();
  await expect(row).toHaveCount(0);

  await page.getByRole("button", { name: /^Review the receipt/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /^Accept EGP/ }).click();
  await expect(page.getByText(/recorded for/)).toBeVisible();
});

test("a double click accepts a receipt once", async ({ page }) => {
  await open(page, "/payments/receipts");
  await page.getByRole("button", { name: /^Review the receipt/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /^Accept EGP/ }).dblclick();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Review the receipt/ })).toHaveCount(2);
  await expect(page.getByText(/recorded for/)).toHaveCount(1);
});

test("an issue closes with a reason", async ({ page }) => {
  await open(page, "/payments/issues");
  await expect(page.getByText("USD 120")).toBeVisible();
  await page.getByRole("button", { name: /^Resolve the issue/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Resolve payment issue" });
  await dialog.getByRole("button", { name: "Resolve" }).click();
  await expect(dialog.getByText("Write a reason")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Reason" }).fill("Sent back from Paymob.");
  await dialog.getByRole("button", { name: "Resolve" }).click();
  await expect(page.getByText("Issue resolved")).toBeVisible();
});

test("a refund checks the amount, then shows processing until it is confirmed", async ({ page }) => {
  await open(page, "/payments/cancellations?review=can-1");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("(today)")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Refund" }).fill("999,999");
  await dialog.getByRole("button", { name: /^Cancel and refund/ }).click();
  await expect(dialog.getByText(/^The family paid EGP/)).toBeVisible();
  await expect(dialog.getByText("Write a reason")).toBeVisible();

  await dialog.getByRole("button", { name: /^Suggested/ }).click();
  await dialog.getByRole("radio", { name: /To the card/ }).click();
  await dialog.getByRole("textbox", { name: "Reason" }).fill("Family moved away.");
  await dialog.getByRole("button", { name: /^Cancel and refund/ }).click();
  await expect(dialog.getByText("Processing refund")).toBeVisible();
  await expect(dialog.getByText("Refunded", { exact: true })).toBeVisible({ timeout: 15_000 });
});

test("staff start a cancellation from the booking", async ({ page }) => {
  await open(page, "/bookings/bkg-10452");
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Cancel booking" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Reason" }).fill("The family called.");
  await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/review=/);
  const dialog = page.getByRole("dialog", { name: /^Cancel .*booking\?$/ });
  await expect(dialog.getByText("The family called.")).toBeVisible();
  await dialog.getByRole("button", { name: "Decline the request" }).click();
  await expect(page.getByRole("dialog", { name: "Decline the request" })).toBeVisible();
});
