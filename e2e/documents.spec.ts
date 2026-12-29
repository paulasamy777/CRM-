import { expect, expectNoAxeErrors, open, test } from "./fixtures";

test("review goes one by one in the order it started", async ({ page }) => {
  await open(page, "/id-review");
  await expect(page.getByText("6 uploads waiting, oldest first")).toBeVisible();
  const first = await page.getByRole("table").locator("tbody a").first().textContent();
  await page.getByRole("button", { name: "Review one by one" }).click();
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText(first!);
  await expect(page.getByText("1 of 6")).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("2 of 6")).toBeVisible();
  const second = await title.textContent();
  for (const box of await page.getByRole("main").getByRole("checkbox").all()) if (!(await box.isChecked())) await box.click();
  await page.keyboard.press("a");
  await expect(page.getByText(`${second}'s ID approved`)).toBeVisible();
  await expect(page.getByText("3 of 6")).toBeVisible();
});

test("approve needs every check, and reject needs a side and a reason", async ({ page }) => {
  await open(page, "/id-review/doc-10450");
  const boxes = page.getByRole("main").getByRole("checkbox");
  await expect(boxes).toHaveCount(3);
  for (const box of await boxes.all()) if (await box.isChecked()) await box.click();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Tick the three checks before you approve.")).toBeVisible();

  await page.getByRole("button", { name: "Zoom in: Front" }).click();
  await page.getByRole("button", { name: "Turn: Front" }).click();
  await expect(page.getByRole("img", { name: "Front" })).toHaveAttribute("style", /rotate\(90deg\)/);

  await page.keyboard.press("r");
  const dialog = page.getByRole("dialog", { name: "Reject Ali Hamdy's ID" });
  await dialog.getByRole("button", { name: /^The photo is blurry/ }).click();
  await dialog.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(dialog.getByText("Pick at least one side")).toBeVisible();
  await expectNoAxeErrors(page);
  await dialog.getByRole("checkbox", { name: "Back" }).click();
  await dialog.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(page.getByText("Ali Hamdy's family will get the reason")).toBeVisible();
});

test("bulk approve takes only uploads that match, and there is no bulk reject", async ({ page }) => {
  await open(page, "/id-review");
  await page.getByRole("checkbox", { name: "Select this page" }).click();
  const bar = page.getByRole("region", { name: "Selected rows" });
  await expect(bar.getByText(/a look first/)).toBeVisible();
  await expect(bar.getByRole("button", { name: /Reject/ })).toHaveCount(0);
  const label = await bar.getByRole("button", { name: /^Approve/ }).textContent();
  await bar.getByRole("button", { name: /^Approve/ }).click();
  await expect(page.getByText(new RegExp(`^${label!.replace(/\D/g, "")} IDs? approved`))).toBeVisible();
});
