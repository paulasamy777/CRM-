import { expect, test } from "@playwright/test";

const FAYOUM = "/field?trip=trp-fayoum-desert-escape";

test("the trip-day app opens and counts without signal, and sends it once when the signal is back (OFF-10, OFF-11)", async ({ page, context }) => {
  await page.goto(FAYOUM);
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password").fill(process.env.DEMO_PASSWORD ?? "a-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/of \d+ on board/)).toBeVisible();
  await page.getByRole("button", { name: "Sheet" }).click();
  await page.waitForEvent("download");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/field")))).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("No signal. You can keep working.")).toBeVisible();
  const count = page.getByRole("status").filter({ hasText: "on board" });
  await expect(count).toContainText(/^0of/);
  await page.getByRole("button", { name: /^Ali Hamdy/ }).click();
  await page.getByRole("button", { name: /^Laila Osama/ }).click();
  await expect(count).toContainText(/^2of/);
  await expect(page.getByText("No signal. 2 waiting to send.")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Sheet" }).click();
  expect((await download).suggestedFilename()).toBe("trip-sheet.pdf");
  // The phone was closed and opened again, still without signal.
  await page.reload();
  await expect(count).toContainText(/^2of/);

  await context.setOffline(false);
  await expect(page.getByText(/waiting to send|Sending/)).toBeHidden({ timeout: 30_000 });
  const saved = await page.evaluate(async () => (await (await fetch("/api/admin/field/trips/trp-fayoum-desert-escape/roster")).json()) as { scans: { bookingId: string }[] });
  expect(saved.scans.map((scan) => scan.bookingId).toSorted()).toEqual(["bkg-10450", "bkg-10451"]);
});
