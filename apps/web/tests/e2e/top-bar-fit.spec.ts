// The editor's top bar keeps its parts apart in every window from 360 pixels up, with everything that
// can stand in it at once: the save status (PG-11.5), the lock and the read-only mark (DM-12), the
// level (TM-03.4), the linked file (PG-09.8) and who else is here (RT-02.1).
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openSample } from "./canvas-behavior-pages";
import { saveInBrowser } from "./diagram-files";
import {
  lockDiagram,
  lockMark,
  overlapsInTopBar,
  readOnlyMark,
  switchTabReadOnly,
  topBar,
} from "./diagram-lock-pages";
import { levelBadge } from "./read-only-editor-pages";
import { drawnTables } from "./version-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Each breakpoint and the width just below it, and a phone. */
const widths = [1440, 1439, 1280, 1279, 1024, 1023, 768, 767, 640, 639, 360];

const saveStatusMark = (page: Page) => page.getByTestId("saved-state-mark");
const shareButton = (page: Page) => topBar(page).getByRole("button", { name: "Share" });
const peopleHere = (page: Page) => topBar(page).getByRole("group", { name: "People here" });
const linkedFile = (page: Page) => topBar(page).getByTestId("linked-file");

async function expectTopBarFits(page: Page): Promise<void> {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await expect(saveStatusMark(page)).toBeVisible({ visible: width < 1024 });
    await expect.poll(() => overlapsInTopBar(page), { message: `at ${width} pixels` }).toEqual([]);
  }
}

const previewStates = [
  { name: "nothing else", query: "", parts: [] },
  { name: "a level and a lock", query: "?show=locked&level=view", parts: [levelBadge, lockMark] },
  {
    name: "a level, a lock and people",
    query: "?show=locked&level=view&people&still",
    parts: [levelBadge, lockMark, peopleHere],
  },
  {
    name: "a level and many people, two of whom follow",
    query: "?show=following&level=view&still",
    parts: [levelBadge, peopleHere],
  },
  { name: "a linked file", query: "?show=opened-file", parts: [] },
  { name: "Save to account", query: "?show=playground", parts: [] },
];

for (const { name, query, parts } of previewStates) {
  test(`PG-11.5 DM-12.3 nothing in the top bar overlaps with ${name}`, async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop${query}`);
    await expect(drawnTables(page).first()).toBeVisible();
    for (const part of [shareButton, ...parts]) {
      await expect(part(page)).toBeVisible();
    }
    if (query.includes("opened-file")) {
      await expect(linkedFile(page)).toBeVisible();
    }
    await expectTopBarFits(page);
    // On the phone, the last width, all of it is still there.
    for (const part of [shareButton, saveStatusMark, ...parts]) {
      await expect(part(page)).toBeInViewport({ ratio: 1 });
    }
  });
}

test("PG-11.5 DM-12.9 nothing overlaps in a locked diagram and a read-only tab with people", async ({
  page,
}) => {
  await page.goto(`${basePath}/d/online-shop?show=locked&people&still`);
  await expect(peopleHere(page)).toBeVisible();
  await switchTabReadOnly(page);
  await expect(readOnlyMark(page)).toBeVisible();
  await expectTopBarFits(page);
  for (const part of [shareButton, saveStatusMark, lockMark, readOnlyMark, peopleHere]) {
    await expect(part(page)).toBeInViewport({ ratio: 1 });
  }
});

test("PG-11.5 DM-12.9 nothing overlaps in the real editor, locked and read-only", async ({
  page,
}) => {
  await openSample(page, "real");
  // Locking saves at once, and a diagram that was never saved would ask where (DM-12.1).
  await saveInBrowser(page);
  await lockDiagram(page);
  await expect(lockMark(page)).toBeVisible();
  await switchTabReadOnly(page);
  await expect(readOnlyMark(page)).toBeVisible();
  await expectTopBarFits(page);
});
