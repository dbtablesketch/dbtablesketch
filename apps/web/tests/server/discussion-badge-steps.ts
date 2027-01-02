// Steps with the discussion badges on the canvas (DS-03, DS-08), for the design preview and the real
// editor.
import { expect, type Locator, type Page } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

import { waitUntilStill } from "../e2e/canvas-behavior-pages";

export const badges = (page: Page): Locator => page.locator("[data-discussion-badge]");
export const badgeOf = (page: Page, objectId: string): Locator =>
  page.locator(`[data-discussion-badge="${objectId}"]`);
/** View > Show discussion badges (DS-08.1). */
export const badgesShortcut = "ControlOrMeta+Alt+;";

const canvas = (page: Page): Locator => page.locator('[data-editor-region="canvas"]');
const zoomLevel = (page: Page): Locator => page.locator("[data-zoom-level]");

/** The steps of the button from 100% down. */
const zoomSteps = [100, 90, 75, 67, 50, 33, 25, 10];

/**
 * Sets the zoom with the button. Each step glides to its level, so the next press waits for it: one in
 * between would go on from the level the glide leads to.
 */
export async function zoomTo(page: Page, percent: number): Promise<void> {
  await page.keyboard.press("ControlOrMeta+0");
  await expect(zoomLevel(page)).toContainText("100%");
  expect(zoomSteps).toContain(percent);
  for (const step of zoomSteps.slice(1, zoomSteps.indexOf(percent) + 1)) {
    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect(zoomLevel(page)).toHaveText(new RegExp(`^\\s*${step}%`));
  }
  await waitUntilStill(page.locator("[data-table-node]").first());
}

type Box = { x: number; y: number; width: number; height: number };
export const areMeeting = (first: Box, second: Box) =>
  first.x < second.x + second.width &&
  second.x < first.x + first.width &&
  first.y < second.y + second.height &&
  second.y < first.y + first.height;

/** The badges and what they must not cover, as they are on the screen. */
export async function expectNothingCovered(page: Page, where: string): Promise<void> {
  const [badgeBoxes, otherBoxes] = await page.evaluate(() => {
    const boxesOf = (selector: string) =>
      [...document.querySelectorAll(selector)].map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { what: `${selector} ${element.textContent?.trim() ?? ""}`, x, y, width, height };
      });
    return [
      boxesOf("[data-discussion-badge]"),
      [
        "[data-testid=table-name]",
        "[data-key-icon]",
        "[data-column-name]",
        "[data-connection-handle]",
        ".column-dot",
        "[data-issue-badge]",
        "[data-group-name]",
        "[data-note-node]",
        "[data-note-resize]",
        "[data-note-controls]",
        "[data-group-controls]",
        "[data-other-selection-names] > span",
      ].flatMap(boxesOf),
    ] as const;
  });
  expect(badgeBoxes.length, where).toBeGreaterThan(0);
  const covered = badgeBoxes.flatMap((badge) =>
    otherBoxes.filter((other) => areMeeting(badge, other)).map((other) => [badge.what, other.what]),
  );
  expect(covered, where).toEqual([]);
}

/**
 * At each zoom the canvas is the same picture with its badges only made invisible, where they would keep
 * what they moved, and with them switched off. On one page, since a view opened a second time can be a
 * pixel higher or lower.
 */
export async function expectBadgesMoveNothing(page: Page, percents: number[]): Promise<void> {
  await page.addStyleTag({
    content: "[data-discussion-badge] { visibility: hidden !important; }",
  });
  const takePicture = async () =>
    PNG.sync.read(await canvas(page).screenshot({ animations: "disabled" }));
  for (const percent of percents) {
    await zoomTo(page, percent);
    await page.mouse.move(0, 0);
    await expect(badges(page).first()).toBeAttached();
    const withBadges = await takePicture();
    await page.keyboard.press(badgesShortcut);
    await expect(badges(page)).toHaveCount(0);
    const without = await takePicture();
    const { width, height } = withBadges;
    expect([without.width, without.height]).toEqual([width, height]);
    const differentPixels = pixelmatch(withBadges.data, without.data, undefined, width, height, {
      threshold: 0.1,
    });
    expect(differentPixels, `at ${percent}%`).toBe(0);
    await page.keyboard.press(badgesShortcut);
  }
}
