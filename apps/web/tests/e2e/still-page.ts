// When nothing on a page fades or glides any more. Until then a text has too little contrast for axe.
import { expect, type Page } from "@playwright/test";

/** Waits for the page's animations and transitions, but for those without an end, such as a spinner. */
export async function waitUntilNothingFades(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (animation) =>
                animation.playState === "running" &&
                animation.effect?.getComputedTiming().endTime !== Infinity,
            ).length,
      ),
    )
    .toBe(0);
}
