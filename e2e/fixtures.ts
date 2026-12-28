import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

/** Waits until the first data is on screen and nothing says "Loading". */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  // The component gallery shows the loading state on purpose.
  if (path.startsWith("/dev/")) return;
  await expect(page.getByRole("status").filter({ hasText: /^Loading/ })).toHaveCount(0);
}

export async function expectNoAxeErrors(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
}

/** UX-11: the page never scrolls sideways. UX-10: every field is at least 16px. */
export async function expectFits(page: Page) {
  const result = await page.evaluate(() => {
    const limit = document.documentElement.clientWidth;
    const inScroller = (el: Element | null): boolean =>
      el !== null && el !== document.body && (/(auto|scroll|hidden|clip)/.test(getComputedStyle(el).overflowX) || inScroller(el.parentElement));
    return {
      scrollWidth: document.documentElement.scrollWidth,
      limit: window.innerWidth,
      offenders: [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > limit + 1 && !inScroller(el.parentElement))
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)}`),
      smallFields: [...document.querySelectorAll("input:not([type=checkbox]):not([type=radio]), select, textarea")]
        .filter((el) => el.getClientRects().length > 0 && parseFloat(getComputedStyle(el).fontSize) < 16)
        .map((el) => el.id),
    };
  });
  expect(result.scrollWidth, `wider than the screen: ${result.offenders.join(", ")}`).toBeLessThanOrEqual(result.limit);
  expect(result.smallFields).toEqual([]);
}

/** Fails a test when the page throws or logs an error. */
export const test = base.extend<{ allowedErrors: RegExp[]; noErrors: void; role: "admin" | "staff" | "manager" | null; signedIn: void }>({
  /** Who is signed in when the test starts. null shows the sign-in page. */
  role: ["admin", { option: true }],
  signedIn: [
    async ({ context, baseURL, role }, run) => {
      const ids = { admin: "usr-mariam", staff: "usr-karim", manager: "usr-salma" };
      if (role) await context.addCookies([{ name: "tripit_mock_user", value: ids[role], url: baseURL }]);
      await run();
    },
    { auto: true },
  ],
  /** For tests that cause an error on purpose. */
  allowedErrors: [[], { option: true }],
  noErrors: [
    async ({ page, allowedErrors }, run) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
      await run();
      expect(errors.filter((error) => !allowedErrors.some((allowed) => allowed.test(error))), "errors on the page").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
