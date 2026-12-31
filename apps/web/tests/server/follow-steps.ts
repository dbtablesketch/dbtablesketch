// Shared steps of the tests of following a person (RT-08) on the server build.
import type { Page } from "@playwright/test";

import { boxOf, card } from "../e2e/canvas-behavior-pages";
import { canvasViewport } from "../e2e/canvas-diagrams";
import { avatarNamed, zoomOf } from "./presence-steps";
import { expect } from "./server-fixture";

export const canvasRegion = (page: Page) => page.getByRole("region", { name: "Diagram canvas" });
export const frame = (page: Page) => page.locator("[data-following-frame]");

type Rectangle = { left: number; top: number; right: number; bottom: number };

/** What the page shows of the diagram, in diagram units from the corner of `users`. */
export async function visibleRectangle(page: Page): Promise<Rectangle> {
  const [canvas, users, zoom] = await Promise.all([
    boxOf(canvasRegion(page)),
    boxOf(card(page, "users")),
    zoomOf(page),
  ]);
  const left = (canvas.x - users.x) / zoom;
  const top = (canvas.y - users.y) / zoom;
  return { left, top, right: left + canvas.width / zoom, bottom: top + canvas.height / zoom };
}

/** Whether all that `leader` shows is in view on `follower`, in the middle. */
export async function isWhollyInView(leader: Page, follower: Page): Promise<boolean> {
  const [theirs, own] = await Promise.all([visibleRectangle(leader), visibleRectangle(follower)]);
  const tolerance = 4;
  const isInside =
    own.left <= theirs.left + tolerance &&
    own.top <= theirs.top + tolerance &&
    own.right >= theirs.right - tolerance &&
    own.bottom >= theirs.bottom - tolerance;
  const isCentered =
    Math.abs(own.left + own.right - theirs.left - theirs.right) / 2 <= tolerance &&
    Math.abs(own.top + own.bottom - theirs.top - theirs.bottom) / 2 <= tolerance;
  // As large as it fits: one side is the same.
  const isAsLargeAsItFits =
    Math.abs(own.right - own.left - (theirs.right - theirs.left)) <= 2 * tolerance ||
    Math.abs(own.bottom - own.top - (theirs.bottom - theirs.top)) <= 2 * tolerance;
  return isInside && isCentered && isAsLargeAsItFits;
}

export const expectWhollyInView = (leader: Page, follower: Page) =>
  expect.poll(() => isWhollyInView(leader, follower)).toBe(true);

/** Pans with two fingers. `users`, by which places are measured, has to stay in view. */
export async function pan(page: Page, deltaX: number, deltaY: number): Promise<void> {
  const canvas = await boxOf(canvasRegion(page));
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  await page.mouse.wheel(deltaX, deltaY);
}

export async function follow(page: Page, accessibleName: string, name: string): Promise<void> {
  await avatarNamed(page, accessibleName).click();
  await expect(frame(page)).toContainText(`Following ${name}`);
}

export const presentationBar = (page: Page) =>
  page.getByRole("toolbar", { name: "Presentation tools" });

export async function present(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(presentationBar(page)).toBeVisible();
}

/** Zooms to 100% with the keys that work while presenting; Ctrl/Cmd+0 is not among them. */
export async function zoomToFullSizeWhilePresenting(page: Page): Promise<void> {
  await expect(async () => {
    const { zoom } = await canvasViewport(page);
    if (Math.abs(zoom - 1) > 0.001) {
      await page.keyboard.press(zoom < 1 ? "=" : "-");
      await page.waitForTimeout(400);
    }
    expect((await canvasViewport(page)).zoom).toBeCloseTo(1, 3);
  }).toPass({ timeout: 15_000 });
}

/** The number of those who follow the page's person, in the top bar or the presentation bar. */
export const followersCount = (page: Page) => page.locator("[data-followers]");
