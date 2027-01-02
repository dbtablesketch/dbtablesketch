// TH-04.4: the text of a primary button and of a red one stays readable while the pointer rests on it.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openSample } from "./canvas-behavior-pages";
import { importDialog, nextButton, pasteField } from "./import-dialog-pages";
import { deleteGroupButton } from "./team-groups-pages";

async function expectReadableUnderPointer(button: Locator): Promise<void> {
  const colorAtRest = await button.evaluate((element) => getComputedStyle(element).backgroundColor);
  await button.hover();
  // The color changes over a moment, and only the last one is what a person reads on.
  await expect
    .poll(() =>
      button.evaluate(
        (element, atRest) =>
          getComputedStyle(element).backgroundColor !== atRest &&
          element.getAnimations().length === 0,
        colorAtRest,
      ),
    )
    .toBe(true);
  await button.evaluate((element) => element.setAttribute("data-hovered-button", ""));
  const results = await new AxeBuilder({ page: button.page() })
    .include("[data-hovered-button]")
    .withRules(["color-contrast"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  expect(results.passes.map((rule) => rule.id)).toEqual(["color-contrast"]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`TH-04.4 a primary button under the pointer (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openSample(page, "real");
    await page.keyboard.press("ControlOrMeta+i");
    const next = nextButton(importDialog(page));
    await pasteField(importDialog(page)).fill("CREATE TABLE orders (id bigint PRIMARY KEY);");
    await expect(next).toBeEnabled();
    await expectReadableUnderPointer(next);
  });

  test(`TH-04.4 a red button in a dialog under the pointer (${colorScheme})`, async ({ page }) => {
    // Without its fade, the dialog's own color does not change any more.
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto(`${basePath}/design-preview/teams/groups`);
    await deleteGroupButton(page, "Backend").click();
    const question = page.getByRole("dialog", { name: "Delete Backend?" });
    await expect(question).toBeVisible();
    await expectReadableUnderPointer(question.getByRole("button", { name: "Delete" }));
  });
}
