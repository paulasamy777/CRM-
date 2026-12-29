import { expect, expectNoAxeErrors, open, test } from "./fixtures";

const FARIDA = "/bookings/bkg-10452";

test("the next installment is recorded with its late fee", async ({ page }) => {
  await open(page, "/bookings?trip=trp-fayoum-desert-escape&view=overdue");
  await page.getByRole("link", { name: "Farida Ali" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Farida Ali · TP-10452");
  await page.getByRole("button", { name: "Record payment" }).click();
  const dialog = page.getByRole("dialog", { name: "Record payment" });
  const amount = dialog.getByLabel("Amount received");
  const due = await amount.inputValue();
  await amount.fill("100");
  await dialog.getByRole("button", { name: /^Record/ }).click();
  await expect(dialog.getByText(/choose Manual correction/)).toBeVisible();
  await expectNoAxeErrors(page);
  await amount.fill(due);
  await dialog.getByRole("radio", { name: "Cash" }).click();
  await dialog.getByRole("button", { name: `Record EGP ${due}` }).click();
  await expect(page.getByText(/recorded for Farida Ali/)).toBeVisible();
  await expect(page.getByText(/Paid by cash/)).toBeVisible();
  await page.getByRole("radio", { name: "History" }).click();
  await expect(page.getByText("Cash payment recorded")).toBeVisible();
});

test("a late fee is waived with a reason", async ({ page }) => {
  await open(page, FARIDA);
  await page.getByRole("button", { name: "Waive" }).click();
  const dialog = page.getByRole("dialog", { name: "Waive late fee" });
  await dialog.getByRole("textbox", { name: "Reason" }).fill("The bank was closed");
  await dialog.getByRole("button", { name: /^Waive EGP/ }).click();
  await expect(page.getByText(/waived by Mariam Adel: “The bank was closed”/)).toBeVisible();
});

test("a held booking shows its hold and the guardian link, and cannot be paid yet", async ({ page }) => {
  await open(page, "/bookings/bkg-10462");
  await expect(page.getByText("Pending permission")).toBeVisible();
  await expect(page.getByText(/^Hold ends in/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy guardian link" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Record payment" })).toHaveCount(0);
  await page.getByRole("button", { name: "Extend", exact: true }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Reason" }).fill("The guardian is travelling");
  await page.getByRole("dialog").getByRole("button", { name: "Extend" }).click();
  await expect(page.getByText("Hold extended")).toBeVisible();
});

test("details change with a reason, health stays closed, notes are saved", async ({ page }) => {
  await open(page, FARIDA);
  await expect(page.getByText("Asthma")).toHaveCount(0);
  await page.getByRole("button", { name: /^Health and food needs/ }).click();
  await expect(page.getByText(/Asthma/)).toBeVisible();
  await page.getByRole("button", { name: "Edit emergency contact" }).click();
  const dialog = page.getByRole("dialog", { name: "Emergency contact" });
  await dialog.getByLabel("Mobile").fill("123");
  await dialog.getByRole("textbox", { name: "Reason" }).fill("New number");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText(/Enter an Egyptian mobile/)).toBeVisible();
  await dialog.getByLabel("Mobile").fill("0100 000 0777");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "0100 000 0777" })).toBeVisible();
  await page.getByLabel("New note").fill("Call after 4 PM");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Call after 4 PM" })).toBeVisible();
});

test.describe("a trip manager", () => {
  test.use({ role: "manager" });
  test("reads a booking and changes nothing", async ({ page }) => {
    await open(page, FARIDA);
    await expect(page.getByRole("heading", { name: "Payments" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Edit|Waive|Record payment|Add note/ })).toHaveCount(0);
    await expect(page.getByText(/Card fee/)).toHaveCount(0);
  });
});
