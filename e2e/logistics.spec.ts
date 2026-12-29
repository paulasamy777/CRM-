import { expect, expectNoAxeErrors, open, test } from "./fixtures";

const ROOMS = "/rooms?trip=trp-fayoum-desert-escape";

test("friends move together from the menu, and the booking shows the room", async ({ page }) => {
  await open(page, ROOMS);
  const room = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Tent 12" }) });
  const move = page.getByRole("button", { name: /^Move .* and / }).first();
  const label = (await move.getAttribute("aria-label"))!;
  const [first, second] = label.replace("Move ", "").split(" and ");
  await move.click();
  await expectNoAxeErrors(page);
  await page.getByRole("menuitem", { name: /^Tent 12/ }).click();
  await expect(room.getByText(first, { exact: true })).toBeVisible();
  await expect(room.getByText(second, { exact: true })).toBeVisible();
  await expect(room.getByText("2 of 4")).toBeVisible();
});

test("a student is dragged into a room, and a full room is refused", async ({ page }) => {
  await open(page, ROOMS);
  const waiting = page.getByText(/of \d+ students$/);
  const before = Number((await waiting.textContent())!.split(" ")[0]);
  const source = page.getByRole("checkbox", { name: /^Select [^&]*$/ }).first().locator("xpath=ancestor::li[1]");
  const size = (await source.getByRole("button", { name: /^Move/ }).getAttribute("aria-label"))!.includes(" and ") ? 2 : 1;
  const target = page.getByRole("heading", { name: "Tent 4", exact: true });
  await target.scrollIntoViewIfNeeded();
  const from = (await source.locator("span[aria-hidden=true]").first().boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 8, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 40, { steps: 4 });
  await page.mouse.move(to.x + 20, to.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect(waiting).toHaveText(new RegExp(`^${before - size} of`));

  await page.getByRole("button", { name: "Edit Tent 1", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Tent 1" });
  await dialog.getByLabel("Beds").fill("1");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText(/Move some out first/)).toBeVisible();
});

test("rooms are added several at a time", async ({ page }) => {
  await open(page, "/rooms?trip=trp-sokhna-sea-days");
  await page.getByRole("button", { name: "Add rooms" }).click();
  const dialog = page.getByRole("dialog", { name: "Add rooms" });
  await dialog.getByLabel("How many rooms").fill("3");
  await dialog.getByLabel("First number").fill("101");
  await expect(dialog.getByText(/Room 101 to Room 103/)).toBeVisible();
  await dialog.getByRole("button", { name: "Add 3 rooms" }).click();
  await expect(page.getByRole("heading", { name: "Room 103" })).toBeVisible();
});

test("a bus gives the next free seats, and a seat can change", async ({ page }) => {
  await open(page, "/buses?trip=trp-fayoum-desert-escape");
  const bus = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Bus B" }) });
  await page.getByRole("button", { name: /^Move/ }).first().click();
  await page.getByRole("menuitem", { name: /^Bus B/ }).click();
  await expect(bus.getByText("seat 1", { exact: true })).toBeVisible();
  await bus.getByRole("button", { name: /^Move/ }).first().click();
  await page.getByRole("menuitem", { name: /^Change/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Seat 9", exact: true }).click();
  await expect(bus.getByText("seat 9", { exact: true })).toBeVisible();
});
