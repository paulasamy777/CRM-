import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("a price is changed in place, and Esc puts it back", async ({ page }) => {
  await open(page, "/settings/estimate-rules");
  const price = page.getByRole("button", { name: /^Change the price of Siwa/ });
  await price.click();
  const input = page.getByLabel(/^Price of Siwa/);
  await input.fill("21000");
  await input.press("Escape");
  await expect(price).toHaveText(/20,500$/);
  await price.click();
  await input.fill("21000");
  await input.press("Enter");
  await expect(price).toHaveText(/21,000$/);
});

test("a rule that covers the same trips gets a warning, and pausing it clears it", async ({ page }) => {
  await open(page, "/settings/estimate-rules");
  await page.getByRole("button", { name: "Add rule" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Destination").fill("Siwa");
  await dialog.getByLabel("Length").fill("4");
  await dialog.getByLabel("Base price for one student").fill("19000");
  await expect(dialog.getByText(/covers some of the same trips/)).toBeVisible();
  await expectNoAxeErrors(page);
  await dialog.getByRole("button", { name: "Add rule" }).click();
  const warning = page.getByText("More than one rule in use covers the same trip");
  await expect(warning).toBeVisible();
  await page.getByRole("button", { name: "Actions for Siwa, 4 days, 3 nights, Any size" }).click();
  await page.getByRole("menuitem", { name: "Pause" }).click();
  await expect(warning).toBeHidden();
});

test("Try it uses adjustments before they are saved", async ({ page }) => {
  await open(page, "/settings/estimate-rules");
  const tryIt = page.getByRole("region", { name: "Try it" });
  await tryIt.getByLabel("Destination").selectOption("Siwa");
  await tryIt.getByLabel("Days").fill("4");
  await tryIt.getByLabel("Students").fill("20");
  await tryIt.getByLabel("Month").selectOption("June");
  await page.getByLabel("Range shown, either side").fill("0");
  await expect(tryIt.getByText("EGP 22,960")).toBeVisible();
  await page.getByLabel("Under 30 students").fill("-10");
  await expect(tryIt.getByText("EGP 18,450")).toBeVisible();
  await page.getByRole("link", { name: "Messages" }).click();
  await expect(page.getByText("Leave without saving?")).toBeVisible();
  await page.getByRole("button", { name: "Stay" }).click();
  await page.getByRole("button", { name: "Save adjustments" }).click();
  await expect(page.getByRole("button", { name: "Save adjustments" })).toBeHidden();
  await tryIt.getByLabel("Days").fill("9");
  await expect(tryIt.getByText("Priced on request")).toBeVisible();
});

test("a message shows a live preview, and an unknown field blocks saving", async ({ page }) => {
  await open(page, "/settings/messages");
  await page.getByRole("button", { name: "Edit Installment reminder" }).click();
  const message = page.getByLabel("Message", { exact: true });
  const preview = page.getByRole("region", { name: "Preview" });
  await message.fill("Dear {boker_name}, ");
  await expect(page.getByText("{boker_name} is not a field of this message")).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(message).toBeVisible();
  await message.fill("Dear ");
  await page.getByRole("button", { name: "Who booked" }).click();
  await expect(message).toHaveValue("Dear {booker_name}");
  await expect(preview.getByText("Dear Hala Mostafa")).toBeVisible();
  await expectNoAxeErrors(page);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(message).toBeHidden();
  await expect(page.getByText("Dear {booker_name}")).toBeVisible();
});

test("the last way to pay stays on, and wrong emails are refused", async ({ page }) => {
  await open(page, "/settings/payments");
  await page.getByRole("switch", { name: "Card" }).click();
  await expect(page.getByRole("switch", { name: "Card" })).not.toBeChecked();
  await page.getByRole("switch", { name: "Cash" }).click();
  await expect(page.getByRole("switch", { name: "InstaPay" })).toBeDisabled();
  await page.getByRole("link", { name: "General" }).click();
  await page.getByRole("button", { name: "Edit New requests go to" }).click();
  await page.getByLabel("Emails").fill("one@example.com\nnot-an-email");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("not-an-email is not an email")).toBeVisible();
});

test("a question is added, moved with the keyboard and removed", async ({ page }) => {
  await open(page, "/content/faq?tab=students");
  await page.getByRole("button", { name: "Add question" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Write the answer")).toBeVisible();
  await dialog.getByLabel("Question").fill("Can I bring snacks?");
  await dialog.getByLabel("Answer").fill("Yes, for the bus.");
  await dialog.getByRole("button", { name: "Save" }).click();
  const items = page.getByRole("main").getByRole("listitem");
  await expect(items.last()).toContainText("Can I bring snacks?");
  const handle = page.getByRole("button", { name: "Move Can I bring snacks?" });
  await handle.focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  await expect(items.last()).toContainText("What should I bring?");
  await page.getByRole("button", { name: "Edit Can I bring snacks?" }).click();
  await dialog.getByRole("button", { name: "Remove question" }).click();
  await expect(page.getByRole("button", { name: "Edit Can I bring snacks?" })).toBeHidden();
});

test("a film needs a photo with a description", async ({ page }) => {
  await open(page, "/content/films");
  await page.getByRole("button", { name: "Add film" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Beach day");
  await dialog.getByLabel("Link").fill("javascript:alert(1)");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Paste a link that starts with https://")).toBeVisible();
  await expect(dialog.getByText("Add a photo", { exact: true })).toBeVisible();
  await dialog.getByLabel("Link").fill("https://example.com/film");
  await dialog.getByLabel("Photo file").setInputFiles("public/images/mock/film-1.webp");
  await expect(dialog.getByRole("button", { name: "Change photo" })).toBeVisible();
  await dialog.getByLabel("Photo description").fill("Students on the beach");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Edit Beach day" })).toBeVisible();
});
