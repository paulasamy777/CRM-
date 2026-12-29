import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("a school is added, and gets a coordinator", async ({ page }) => {
  await open(page, "/schools");
  await page.getByRole("button", { name: "Add school" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add school" }).click();
  await expect(dialog.getByText("Write the name of the school")).toBeVisible();
  await dialog.getByLabel("School name").fill("Lotus Test School");
  await dialog.getByLabel("School code").fill("lotus-27");
  await expectNoAxeErrors(page);
  await dialog.getByRole("button", { name: "Add school" }).click();

  await expect(page.getByRole("heading", { name: "Lotus Test School" })).toBeVisible();
  await expect(page.getByText("LOTUS-27")).toBeVisible();
  await page.getByRole("button", { name: "Add coordinator" }).click();
  await dialog.getByLabel("Name").fill("Test Coordinator");
  await dialog.getByLabel("Email").fill("coordinator@example.com");
  await dialog.getByLabel("Mobile").fill("0123");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText(/Enter an Egyptian mobile number/)).toBeVisible();
  await dialog.getByLabel("Mobile").fill("0100 123 4567");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "coordinator@example.com" })).toBeVisible();
});

test("a school code cannot be used twice", async ({ page }) => {
  await open(page, "/schools/sch-riverside");
  const code = (await page.getByText("School code").locator("xpath=following-sibling::div/span").textContent())!;
  await open(page, "/schools/sch-nile");
  await page.getByRole("button", { name: "Edit school details" }).click();
  await page.getByRole("dialog").getByLabel("School code").fill(code);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog").getByText(`Another school uses the code ${code}.`)).toBeVisible();
});

test("a family is found by both ways to write the phone, and the phone can change", async ({ page }) => {
  await open(page, "/families/fam-10452");
  const heading = page.getByRole("heading", { level: 1 });
  const name = (await heading.textContent())!;
  const phone = (await page.locator('a[href^="tel:"]').first().getAttribute("href"))!.replace("tel:", "");
  for (const text of [phone, phone.replace("+20", "0")]) {
    await open(page, `/families?q=${encodeURIComponent(text)}`);
    await expect(page.getByRole("link", { name }).first()).toBeVisible();
    await expect(page.getByText(/^1 famil|^1 of|1–1 of 1/i).first()).toBeVisible();
  }
  await page.getByRole("link", { name }).first().click();
  await page.getByRole("button", { name: "Edit account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Mobile").fill("01112223334");
  await dialog.getByLabel(/reason/i).fill("The family changed their number");
  await dialog.getByRole("button", { name: /save/i }).click();
  await expect(page.getByRole("link", { name: "0111 222 3334" })).toBeVisible();
});
