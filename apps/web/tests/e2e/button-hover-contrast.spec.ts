// TH-04.4: the text of a primary button stays readable while the pointer rests on it.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { openSample } from "./canvas-behavior-pages";
import { importDialog, nextButton, pasteField } from "./import-dialog-pages";

for (const colorScheme of ["light", "dark"] as const) {
  test(`TH-04.4 a primary button under the pointer (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openSample(page, "real");
    await page.keyboard.press("ControlOrMeta+i");
    const next = nextButton(importDialog(page));
    await pasteField(importDialog(page)).fill("CREATE TABLE orders (id bigint PRIMARY KEY);");
    await expect(next).toBeEnabled();
    const colorAtRest = await next.evaluate((button) => getComputedStyle(button).backgroundColor);
    await next.hover();
    // The color changes over a moment, and only the last one is what a person reads on.
    await expect
      .poll(() =>
        next.evaluate(
          (button, atRest) =>
            getComputedStyle(button).backgroundColor !== atRest &&
            button.getAnimations().length === 0,
          colorAtRest,
        ),
      )
      .toBe(true);
    await next.evaluate((button) => button.setAttribute("data-hovered-button", ""));
    const results = await new AxeBuilder({ page })
      .include("[data-hovered-button]")
      .withRules(["color-contrast"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
    expect(results.passes.map((rule) => rule.id)).toEqual(["color-contrast"]);
  });
}
