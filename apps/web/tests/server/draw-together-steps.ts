// Shared steps of the tests of drawing together while presenting (RT-09) on the server build.
import type { Page } from "@playwright/test";

import { present, presentationBar } from "./follow-steps";
import {
  type LiveFrame,
  openForMemberAndAdmin,
  screenPointOf,
  type SeveralPeople,
  zoomOf,
} from "./presence-steps";
import { expect } from "./server-fixture";

export type Place = { x: number; y: number };

export const shareToggle = (page: Page) =>
  presentationBar(page).getByRole("button", { name: "Share my drawings" });
export const ownDrawings = (page: Page) =>
  page.locator("[data-presentation-drawings] [data-drawing]");
export const othersDrawings = (page: Page) => page.locator("[data-others-drawings] [data-drawing]");
/** What the page's person draws, as the page sends it. */
export const isDrawing = ({ text }: LiveFrame) => text.startsWith('{"type":"drawing"');
/** What the server tells of the others' drawings. */
export const isDrawingsNews = ({ text }: LiveFrame) => text.startsWith('{"type":"drawings"');
export const barButton = (page: Page, name: string) =>
  presentationBar(page).getByRole("button", { name, exact: true });

export async function chooseTool(page: Page, name: string): Promise<void> {
  await presentationBar(page).getByRole("radio", { name, exact: true }).click();
}

/**
 * Draws through these points of the diagram, and lets go at the last one unless told otherwise. Tells
 * when the pen went down.
 */
export async function draw(page: Page, places: Place[], isLetGo = true): Promise<number> {
  const points = await Promise.all(places.map((place) => screenPointOf(page, place)));
  await page.mouse.move(points[0]!.x, points[0]!.y);
  const startedAt = Date.now();
  await page.mouse.down();
  for (const point of points.slice(1)) {
    await page.mouse.move(point.x, point.y, { steps: 5 });
  }
  if (isLetGo) {
    await page.mouse.up();
  }
  return startedAt;
}

/** The admin and the member present, the admin in a smaller window and so at another zoom. */
export async function openForTwoWhoPresent(people: SeveralPeople) {
  const { adminPage } = await openForMemberAndAdmin(people);
  await adminPage.setViewportSize({ width: 1100, height: 800 });
  await present(adminPage);
  await present(people.page);
  await expect
    .poll(async () => Math.abs((await zoomOf(adminPage)) - (await zoomOf(people.page))))
    .toBeGreaterThan(0.05);
  return { adminPage, page: people.page };
}

export async function share(page: Page): Promise<void> {
  await shareToggle(page).click();
  await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "true");
}
