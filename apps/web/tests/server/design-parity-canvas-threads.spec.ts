// Pictures of the design preview's threads to look at, at three zooms in both themes, which CI keeps for a
// day (ci.yml, server-e2e). The real canvas is held against them once it has pins; until then a pin is
// held against itself: it is the same drawing at every zoom.
import { boxOf } from "../e2e/canvas-behavior-pages";
import { themes } from "../e2e/design-parity-pages";
import { setUpThroughApi } from "./account-steps";
import { bubble, openThreadsPreview, pinNamed, pins } from "./canvas-thread-steps";
import { zoomTo } from "./discussion-badge-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test.beforeEach(({ request }) => setUpThroughApi(request));

for (const theme of themes) {
  test(`Pictures of the threads at 100%, 50% and 25% in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await openThreadsPreview(page, "?show=threads&badges");
    for (const percent of [100, 50, 25]) {
      await zoomTo(page, percent);
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `test-results/pictures/threads-${percent}-${theme}.png` });
      await expect(pins(page).first()).toBeAttached();
      const { width, height } = await boxOf(pins(page).first());
      expect(width, `at ${percent}%`).toBeCloseTo(28, 0);
      expect(height, `at ${percent}%`).toBeCloseTo(34, 0);
    }
    await pinNamed(page, /^Thread by Rezaul about table orders/).click();
    await expect(bubble(page)).toContainText("Then the reports have to convert it.");
    await page.screenshot({ path: `test-results/pictures/threads-bubble-${theme}.png` });

    await openThreadsPreview(page, "?show=threads-connecting");
    await expect(page.locator("[data-connecting-to]")).toBeAttached();
    await expect(page.locator("[data-connecting-sign]")).toHaveCount(1);
    await page.screenshot({ path: `test-results/pictures/threads-connecting-${theme}.png` });
  });
}
