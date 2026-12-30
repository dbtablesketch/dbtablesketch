// Pictures of the preview's AI tab to look at, in both themes, which CI keeps for a day (ci.yml,
// server-e2e). They are compared with nothing until the editor has the tab (CV-19).
import { setUpThroughApi } from "./account-steps";
import { openAssistantPreview } from "./assistant-steps";
import { rightPanel } from "./discussion-steps";
import { test } from "./server-fixture";

const viewNames = [
  "assistant",
  "assistant-empty",
  "assistant-consent",
  "assistant-words",
  "assistant-counting",
  "assistant-left-out",
  "assistant-cut-off",
  "assistant-stopped",
  "assistant-applied",
  "assistant-broke-off",
  "assistant-limit",
  "assistant-read-only",
  "assistant-not-saved",
];

test.beforeEach(({ request }) => setUpThroughApi(request));

for (const viewName of viewNames) {
  test(`Pictures of the preview's ${viewName}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAssistantPreview(page, viewName);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.evaluate(() => document.fonts.ready);
      await rightPanel(page).screenshot({
        path: `test-results/pictures/${viewName}-${colorScheme}.png`,
      });
    }
  });
}

for (const [screen, viewport] of [
  ["small-window", { width: 1024, height: 768 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`Pictures of the preview's assistant on a ${screen}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openAssistantPreview(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.screenshot({
        path: `test-results/pictures/assistant-${screen}-${colorScheme}.png`,
      });
    }
  });
}
