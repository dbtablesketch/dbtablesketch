// A table that a guide lines up with another one (CV-14.3): it stays there while it is held and let go,
// on the real canvas, where Svelte Flow itself drags on the grid.
import { expect, test } from "@playwright/test";

import { boxOf, header, openSample } from "./canvas-behavior-pages";
import { nodePosition } from "./canvas-diagrams";

const gridStep = 12;

test("CV-14.3 a table that a guide holds and that is let go there never shows at its place on the grid (real)", async ({
  page,
}) => {
  await openSample(page, "real");
  const users = page.locator('.svelte-flow__node[data-id="users"]');
  const start = await boxOf(header(page, "users"));
  const pointer = { x: Math.round(start.x) + 40, y: Math.round(start.y) + 12 };
  await page.mouse.move(pointer.x, pointer.y);
  await page.mouse.down();
  await page.mouse.move(pointer.x + 60, pointer.y + 60, { steps: 8 });
  // The guide holds it between two steps of the grid, or this would show nothing.
  await expect.poll(async () => (await nodePosition(users)).y % gridStep).not.toBe(0);
  const held = await nodePosition(users);

  // Every place it has from now on.
  const shownPlaces = await users.evaluateHandle((element) => {
    const places: string[] = [];
    new MutationObserver(() => places.push((element as HTMLElement).style.transform)).observe(
      element,
      { attributes: true, attributeFilter: ["style"] },
    );
    return places;
  });
  const heldTransform = await users.evaluate((element) => (element as HTMLElement).style.transform);
  // Across a step of the grid, still within the guide's reach.
  for (let down = 59; down >= 51; down -= 1) {
    await page.mouse.move(pointer.x + 60, pointer.y + down);
  }
  await page.mouse.up();
  // The core has the move once there is something to undo.
  const controls = page.getByRole("toolbar", { name: "Canvas controls" });
  await expect(controls.getByRole("button", { name: "Undo" })).toBeEnabled();
  await expect(users).not.toHaveClass(/dragging/);
  const places = await shownPlaces.jsonValue();
  expect([...new Set(places)].filter((place) => place !== heldTransform)).toEqual([]);
  expect(await nodePosition(users)).toEqual(held);
});
