import { expect, open, test } from "./fixtures";
import { ROUTES } from "./routes";

/** Pages behind a permission that load data. */
const PAGES = ROUTES.filter((route) => !route.startsWith("/dev/") && !["/no-access", "/set-password", "/forgot-password"].includes(route));
const withMock = (route: string, state: string) => `${route}${route.includes("?") ? "&" : "?"}mock=${state}`;
/** The first permission in the page guard. The trip-day app is for trip managers, and Staff get it when an Admin turns it on. */
const ADMIN_ONLY = /^\/(content|team|roles|settings|audit|field)/;
const MANAGER = /^\/(today|bookings|trips|rooms|buses|field)/;

test.describe("when the server fails", () => {
  for (const route of PAGES) {
    test(`${route} says so and offers another try`, async ({ page }) => {
      await page.goto(withMock(route, "error"));
      await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible({ timeout: 15_000 });
    });
  }
});

test.describe("when there is nothing yet", () => {
  // An open dialog hides the page behind it from this check.
  for (const route of PAGES.filter((item) => !item.includes("review="))) {
    test(`${route} still opens`, async ({ page }) => {
      await open(page, withMock(route, "empty"));
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("main").getByText("Something went wrong")).toHaveCount(0);
    });
  }
});

for (const [role, allowed] of [["staff", (route: string) => !ADMIN_ONLY.test(route)], ["manager", (route: string) => MANAGER.test(route)]] as const) {
  test.describe(`signed in as ${role}`, () => {
    test.use({ role });
    for (const route of PAGES) {
      test(`${route} ${allowed(route) ? "opens" : "is closed"}`, async ({ page }) => {
        await open(page, route);
        const closed = page.getByRole("heading", { name: /access/i });
        if (allowed(route)) await expect(closed).toHaveCount(0);
        else await expect(closed.first()).toBeVisible();
      });
    }
  });
}
