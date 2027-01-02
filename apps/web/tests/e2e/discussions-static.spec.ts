// The static build has no discussions (DS-07.6): no tab, menu item, palette entry, line in the
// shortcuts sheet or key, in the editor and the design preview. `scripts/bundle-size.ts` looks at the
// build's files.
import { expect, test } from "@playwright/test";

import { emptyCanvasPoint, header, openSample, sides } from "./canvas-behavior-pages";
import { paletteOptions } from "./switch-diagram-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const side of sides) {
  test(`DS-07.6 the static build does not mention discussions (${side})`, async ({ page }) => {
    await openSample(page, side);
    const anyDiscussion = page.getByText(/discuss/i);
    const panel = page.getByRole("complementary", { name: "Right panel" });
    await expect(panel.getByRole("tab")).toHaveText([/^Issues/, /^History/]);

    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "View" })
      .click();
    await expect(page.getByRole("menu")).toBeVisible();
    await expect(anyDiscussion).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await header(page, "orders").click({ button: "right", position: { x: 40, y: 12 } });
    await expect(page.getByRole("menuitem", { name: "View docs" })).toBeVisible();
    await expect(anyDiscussion).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    const emptyPoint = await emptyCanvasPoint(page);
    await page.mouse.click(emptyPoint.x, emptyPoint.y, { button: "right" });
    await expect(page.getByRole("menuitem", { name: "Select every table" })).toBeVisible();
    await expect(anyDiscussion).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.getByRole("combobox").fill("discuss");
    await expect(paletteOptions(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+/");
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(sheet).toBeVisible();
    await expect(anyDiscussion).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+;");
    await page.keyboard.press("ControlOrMeta+Shift+;");
    await expect(panel.getByRole("tab", { name: "Issues" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(anyDiscussion).toHaveCount(0);
  });
}
