// The group toolbar's place on both canvases (#1087): once open it stays where it is, so a click
// on Delete group reaches it.
import { expect, test, type Page } from "@playwright/test";

import {
  centerOf,
  groupRegion,
  groupToggle,
  groupToolbar,
  openSample,
  panGroupControlsIntoView,
  selectGroup,
  sides,
} from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** How long the toolbar's place is read after it opens. */
const watchedMilliseconds = 1000;

/**
 * Reads the toolbar's place in every frame, from the first one that has it until a second later,
 * and gives each different place once, with the number of frames read.
 */
function watchToolbarPlaces(
  page: Page,
  groupId: string,
): Promise<{ places: string[]; frameCount: number }> {
  return page.evaluate(
    async ({ wantedGroupId, milliseconds }) => {
      const places = new Set<string>();
      let frameCount = 0;
      let openedAt: number | null = null;
      while (openedAt === null || performance.now() - openedAt < milliseconds) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const toolbar = document.querySelector(
          `[role="toolbar"][data-group-controls="${wantedGroupId}"]`,
        );
        if (toolbar) {
          openedAt ??= performance.now();
          const { x, y, width, height } = toolbar.getBoundingClientRect();
          places.add(JSON.stringify({ x, y, width, height }));
          frameCount += 1;
        } else if (openedAt !== null) {
          places.add("closed");
        }
      }
      return { places: [...places], frameCount };
    },
    { wantedGroupId: groupId, milliseconds: watchedMilliseconds },
  );
}

for (const side of sides) {
  test(`GR-05.1 the group toolbar keeps its place from its first frame on, and Delete group is hit there (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await selectGroup(page, "sales");
    await panGroupControlsIntoView(page, "sales");
    const watched = watchToolbarPlaces(page, "sales");
    await groupToggle(page, "sales").click();
    const { places, frameCount } = await watched;
    expect(places).toHaveLength(1);
    expect(frameCount).toBeGreaterThan(5);

    // A plain press of the mouse: no scrolling into view and no second try.
    const deleteButton = await centerOf(
      groupToolbar(page, "sales").getByRole("button", { name: "Delete group" }),
    );
    await page.mouse.click(deleteButton.x, deleteButton.y);
    await expect(groupRegion(page, "sales")).toHaveCount(0);
  });
}
