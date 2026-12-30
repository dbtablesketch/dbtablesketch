// Following a person on the canvas, against the real binary (RT-08.1 to RT-08.3, RT-08.7).
import type { Page } from "@playwright/test";

import { boxOf, card, header, waitUntilStill } from "../e2e/canvas-behavior-pages";
import { paletteOptions, searchInPalette } from "../e2e/switch-diagram-pages";
import { admin, member } from "./account-steps";
import {
  avatarNamed,
  openForGuest,
  openForMemberAndAdmin,
  wideScreen,
  zoomOf,
} from "./presence-steps";
import { expect, test } from "./server-fixture";
import { cleo } from "./team-steps";

test.use({ viewport: wideScreen });

const adminEditing = `${admin.name}, editing`;
const guestViewing = `${cleo.name}, viewing`;

const canvasRegion = (page: Page) => page.getByRole("region", { name: "Diagram canvas" });
const frame = (page: Page) => page.locator("[data-following-frame]");

type Rectangle = { left: number; top: number; right: number; bottom: number };

/** What the page shows of the diagram, in diagram units from the corner of `users`. */
async function visibleRectangle(page: Page): Promise<Rectangle> {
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
async function isWhollyInView(leader: Page, follower: Page): Promise<boolean> {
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

const expectWhollyInView = (leader: Page, follower: Page) =>
  expect.poll(() => isWhollyInView(leader, follower)).toBe(true);

/** Pans with two fingers. `users`, by which places are measured, has to stay in view. */
async function pan(page: Page, deltaX: number, deltaY: number): Promise<void> {
  const canvas = await boxOf(canvasRegion(page));
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  await page.mouse.wheel(deltaX, deltaY);
}

async function follow(page: Page, accessibleName: string, name: string): Promise<void> {
  await avatarNamed(page, accessibleName).click();
  await expect(frame(page)).toContainText(`Following ${name}`);
}

/** Keeps the times and places of `users` on the page's screen, one for each place it was at. */
async function recordPlaces(page: Page): Promise<() => Promise<{ x: number; at: number }[]>> {
  await card(page, "users").evaluate((element) => {
    const places: { x: number; at: number }[] = [];
    Object.assign(window, { recordedPlaces: places });
    const look = () => {
      const { x } = element.getBoundingClientRect();
      if (places.length === 0 || Math.abs(places.at(-1)!.x - x) > 0.5) {
        places.push({ x, at: Date.now() });
      }
      requestAnimationFrame(look);
    };
    look();
  });
  return () =>
    page.evaluate(
      () => (window as unknown as { recordedPlaces: { x: number; at: number }[] }).recordedPlaces,
    );
}

test("RT-08.1 with three people a click, Enter and the command palette follow, and a second click stops", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage } = await openForMemberAndAdmin(people);
  const guestPage = await openForGuest(people);
  await pan(adminPage, -220, -90);
  await adminPage.getByRole("button", { name: "Zoom in" }).click();
  await pan(guestPage, -160, -40);

  await follow(page, adminEditing, admin.name);
  await expect(avatarNamed(page, adminEditing)).toHaveAttribute("aria-pressed", "true");
  await expectWhollyInView(adminPage, page);
  // It stays with them.
  await pan(adminPage, 120, 40);
  await expectWhollyInView(adminPage, page);

  // Another one in place of the first.
  await avatarNamed(page, guestViewing).focus();
  await page.keyboard.press("Enter");
  await expect(frame(page)).toContainText(`Following ${cleo.name}`);
  await expect(avatarNamed(page, adminEditing)).toHaveAttribute("aria-pressed", "false");
  await expectWhollyInView(guestPage, page);

  await avatarNamed(page, guestViewing).click();
  await expect(frame(page)).toHaveCount(0);
  await waitUntilStill(card(page, "users"));
  const stayedAt = await visibleRectangle(page);
  await pan(guestPage, 100, 0);
  await expect.poll(() => isWhollyInView(guestPage, page)).toBe(false);
  expect(await visibleRectangle(page)).toEqual(stayedAt);

  await searchInPalette(page, `Follow ${admin.name}`);
  await paletteOptions(page)
    .filter({ hasText: `Follow ${admin.name}` })
    .click();
  await expect(frame(page)).toContainText(`Following ${admin.name}`);
  await expectWhollyInView(adminPage, page);
});

for (const [shape, viewport] of Object.entries({
  wide: { width: 1800, height: 700 },
  tall: { width: 1300, height: 1300 },
})) {
  test(`RT-08.2 in a ${shape} window all that the person sees is in view, within 500 ms`, async ({
    page,
    request,
    browser,
    server,
  }) => {
    await page.setViewportSize(viewport);
    const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
    await follow(page, adminEditing, admin.name);
    await expectWhollyInView(adminPage, page);

    const [readLeaderPlaces, readFollowerPlaces] = await Promise.all([
      recordPlaces(adminPage),
      recordPlaces(page),
    ]);
    await pan(adminPage, -260, -110);
    await expectWhollyInView(adminPage, page);
    await waitUntilStill(card(page, "users"));
    const [leaderPlaces, followerPlaces] = await Promise.all([
      readLeaderPlaces(),
      readFollowerPlaces(),
    ]);
    expect(leaderPlaces.length).toBeGreaterThan(1);
    expect(followerPlaces.at(-1)!.at - leaderPlaces.at(-1)!.at).toBeLessThanOrEqual(500);

    await adminPage.getByRole("button", { name: "Zoom out" }).click();
    await expectWhollyInView(adminPage, page);
    await adminPage.getByRole("button", { name: "Zoom in" }).click();
    await expectWhollyInView(adminPage, page);
    // A window of another size shows all of it again, without a move of theirs.
    await page.setViewportSize({ width: 1400, height: 900 });
    await expectWhollyInView(adminPage, page);
  });
}

test("RT-08.2 with reduced motion the canvas jumps", async ({ page, request, browser, server }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  // One move of the leader's is one view then.
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await follow(page, adminEditing, admin.name);
  await expectWhollyInView(adminPage, page);
  await waitUntilStill(card(page, "users"));

  const readPlaces = await recordPlaces(page);
  await adminPage.getByRole("button", { name: "Zoom in" }).click();
  await expectWhollyInView(adminPage, page);
  await waitUntilStill(card(page, "users"));
  expect(await readPlaces()).toHaveLength(2);
});

test("RT-08.3 Stop, Escape, a pan, a drag and a zoom of one's own end following", async ({
  page,
  request,
  browser,
  server,
}) => {
  await openForMemberAndAdmin({ page, request, browser, server });
  const canvas = await boxOf(canvasRegion(page));
  const middle = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height - 60 };
  const ways: Record<string, () => Promise<void>> = {
    stop: () =>
      frame(page)
        .getByRole("button", { name: `Stop following ${admin.name}` })
        .click(),
    escape: () => page.keyboard.press("Escape"),
    wheel: () => pan(page, 40, 20),
    drag: async () => {
      await page.keyboard.down("Space");
      await page.mouse.move(middle.x, middle.y);
      await page.mouse.down();
      await page.mouse.move(middle.x + 60, middle.y - 30, { steps: 4 });
      await page.mouse.up();
      await page.keyboard.up("Space");
    },
    zoomButton: () => page.getByRole("button", { name: "Zoom in" }).click(),
    fitKey: () => page.keyboard.press("Shift+1"),
  };
  for (const [way, end] of Object.entries(ways)) {
    await follow(page, adminEditing, admin.name);
    // Keys go to the canvas, not to the avatar.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await end();
    await expect(frame(page), way).toHaveCount(0);
    await expect(avatarNamed(page, adminEditing), way).toHaveAttribute("aria-pressed", "false");
  }
});

test("RT-08.3 selecting and editing go on while following", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await follow(page, adminEditing, admin.name);
  await expectWhollyInView(adminPage, page);
  await waitUntilStill(card(page, "users"));
  await header(page, "users").click({ position: { x: 40, y: 2 } });
  const corners = card(page, "users").locator("[data-table-corner-mark]");
  await expect(corners).toHaveCount(4);
  await page.keyboard.press("ArrowRight");
  await expect(frame(page)).toBeVisible();
  // The first Escape is the selection's.
  await page.keyboard.press("Escape");
  await expect(corners).toHaveCount(0);
  await expect(frame(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(frame(page)).toHaveCount(0);
});

test("RT-08.3 following ends with a message when the person leaves", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage } = await openForMemberAndAdmin(people);
  const guestPage = await openForGuest(people);
  await follow(page, adminEditing, admin.name);
  await follow(guestPage, `${member.name}, editing`, member.name);
  await adminPage.context().close();
  await expect(frame(page)).toHaveCount(0);
  await expect(page.getByText(`${admin.name} left, so you no longer follow them.`)).toBeVisible();
  // Somebody else's leaving ends nothing.
  await expect(frame(guestPage)).toContainText(`Following ${member.name}`);
});

test("RT-08.7 a reload opens at one's own last view, not at the followed one", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await pan(page, -130, -70);
  // The view is saved shortly after it stops moving.
  await page.waitForTimeout(500);
  const ownView = await visibleRectangle(page);
  await pan(adminPage, -260, -120);
  await follow(page, adminEditing, admin.name);
  await expectWhollyInView(adminPage, page);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(card(page, "users")).toBeVisible();
  await expect
    .poll(async () => {
      const { left, top } = await visibleRectangle(page);
      return Math.max(Math.abs(left - ownView.left), Math.abs(top - ownView.top));
    })
    .toBeLessThanOrEqual(3);
});
