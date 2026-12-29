import { expect, expectNoAxeErrors, open, test } from "./fixtures";

const TRIP = "/trips/trp-fayoum-desert-escape";

test("a new draft lists what is missing before it can be published", async ({ page }) => {
  await open(page, "/trips?new=1");
  const dialog = page.getByRole("dialog", { name: "New trip" });
  await dialog.getByLabel("Trip name").fill("Dahab Reef Week");
  await dialog.getByLabel("Destination").fill("Dahab");
  await dialog.getByLabel("First day").fill("2027-04-10");
  await dialog.getByLabel("Last day").fill("2027-04-12");
  await dialog.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dahab Reef Week");
  await page.getByRole("button", { name: "Publish" }).click();
  const missing = page.getByRole("dialog", { name: "Not ready to publish yet" });
  await expect(missing.getByText("Add a cover photo.")).toBeVisible();
  await missing.getByRole("link", { name: "Price and extras" }).first().click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Edit Per student" }).click();
  await page.getByLabel("Price per student").fill("9,000");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Preview" }).getByText("EGP 9,000 per student")).toBeVisible();
});

test("one row is open at a time, and leaving asks about unsaved changes", async ({ page }) => {
  await open(page, `${TRIP}/basics`);
  await page.getByRole("button", { name: "Edit Trip name" }).click();
  const name = page.getByRole("textbox", { name: "Trip name" });
  await expect(name).toBeFocused();
  await name.fill("Fayoum Desert Weekend");
  await expectNoAxeErrors(page);
  await page.getByRole("button", { name: "Edit Destination" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Stay" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fayoum Desert Weekend");
  await expect(page.getByText("All changes saved")).toBeVisible();

  await page.getByRole("button", { name: "Edit Dates" }).click();
  await expect(page.getByText("Families who booked get a WhatsApp update when dates change.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Edit Dates" })).toBeFocused();
});

test("a photo is added, described and removed", async ({ page }) => {
  await open(page, `${TRIP}/basics`);
  const photos = page.getByRole("button", { name: /^Open photo/ });
  await expect(photos).toHaveCount(2);
  await page.locator('input[type="file"]').setInputFiles("public/images/mock/gallery-2.webp");
  await expect(photos).toHaveCount(3);
  await photos.nth(2).click();
  const dialog = page.getByRole("dialog", { name: "Photo" });
  await dialog.getByLabel("Description").fill("Tents at the lake camp");
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Open photo 3: Tents at the lake camp" }).click();
  await dialog.getByRole("button", { name: "Remove photo" }).click();
  await expect(photos).toHaveCount(2);
});

test("a new price moves the last installment, and the plan has to add up", async ({ page }) => {
  await open(page, `${TRIP}/pricing`);
  await page.getByRole("button", { name: "Edit Per student" }).click();
  await page.getByLabel("Price per student").fill("15,000");
  await expect(page.getByText(/Installment 3 becomes EGP 5,250/)).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Edit Per student" })).toBeVisible();

  await page.getByRole("link", { name: /^Payments ?, complete/ }).click();
  await page.getByRole("button", { name: "Edit Plan" }).click();
  await page.getByRole("group", { name: "Installment 2" }).getByLabel("Amount").fill("5,000");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "EGP 250 more than the trip price." })).toBeVisible();
  await page.getByRole("button", { name: "Make the last one EGP 5,000" }).click();
  await expect(page.getByText("Adds up to EGP 15,000")).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Edit Plan" })).toBeVisible();
});

test("refund tiers refuse a gap in the numbers, and extras can be added", async ({ page }) => {
  await open(page, `${TRIP}/pricing`);
  await page.getByRole("button", { name: "Edit Refund tiers" }).click();
  await page.getByRole("button", { name: "Remove tier 3" }).click();
  await expect(page.getByText("Less than 30 days before")).toBeVisible();
  await page.getByLabel("Refund").first().fill("40");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("A later cancellation cannot give back more than an earlier one.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Leave" }).click();

  await page.getByRole("button", { name: "Add extra" }).click();
  const dialog = page.getByRole("dialog", { name: "Add extra" });
  await dialog.getByLabel("Name").fill("Kayak tour");
  await dialog.getByLabel("Price").fill("450");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("switch", { name: "Offer Kayak tour" })).toBeChecked();
});

test("closing room picks asks first, and seats cannot go below what is booked", async ({ page }) => {
  await open(page, `${TRIP}/room`);
  await page.getByRole("button", { name: "Close now" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Close now" }).click();
  await expect(page.getByText("Closed by staff")).toBeVisible();

  await page.getByRole("link", { name: /^Who can book/ }).click();
  await page.getByRole("button", { name: "Edit Seats" }).click();
  await page.getByRole("textbox", { name: "Seats" }).fill("3");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/seats are already booked/)).toBeVisible();
});

test("unpublish takes the trip off the site", async ({ page }) => {
  await open(page, `${TRIP}/basics`);
  await expect(page.getByRole("link", { name: "View on site" })).toBeVisible();
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Unpublish" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByText("Trip is a draft again")).toBeVisible();
  await expect(page.getByRole("link", { name: "View on site" })).toHaveCount(0);
});
