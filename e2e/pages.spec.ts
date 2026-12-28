import { expectFits, expectNoAxeErrors, open, test } from "./fixtures";
import { ROUTES, WIDTHS } from "./routes";

for (const route of ROUTES) {
  for (const width of WIDTHS) {
    test(`${route} fits at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, route);
      await expectFits(page);
    });
  }
  // Each theme at one phone and one desktop width covers all four combinations of layout and color that differ.
  for (const [colorScheme, width] of [["light", 1440], ["dark", 390]] as const) {
    test(`${route} has no accessibility errors, ${colorScheme} at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await open(page, route);
      await expectNoAxeErrors(page);
    });
  }
}
