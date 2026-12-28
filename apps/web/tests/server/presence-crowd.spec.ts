// More people than there are avatars for, against the real binary (RT-02.1, RT-02.9): reached and used
// by keyboard, checked with axe, and with reduced motion. The speed with 20 people is measured in
// tests/performance/presence-speed.spec.ts.
import type { Page } from "@playwright/test";

import { boxOf } from "../e2e/canvas-behavior-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { grantLevel, readTeamId, shareShopWithMember } from "./access-steps";
import { onlineShopId, openOnlineShop } from "./diagram-steps";
import { connectPerson, makeCrowd } from "./presence-crowd-steps";
import {
  avatarNamed,
  avatars,
  otherPointers,
  peopleHere,
  screenPointOf,
  wideScreen,
} from "./presence-steps";
import { expect, test } from "./server-fixture";
import { readPeople } from "./team-steps";

test.use({ viewport: wideScreen });

const crowdSize = 7;
/** What the person with this number sees of the canvas; `users` is in all of them. */
const viewOf = (personNumber: number) => ({
  x: -20 * personNumber,
  y: 0,
  width: 1000,
  height: 700 + 40 * personNumber,
});

/** How far the middle of the page's canvas is from the middle of what that person sees. */
async function distanceFromViewOf(page: Page, personNumber: number): Promise<number> {
  const { x, y, width, height } = viewOf(personNumber);
  const canvas = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
  const middle = await screenPointOf(page, { x: x + width / 2, y: y + height / 2 });
  return Math.max(
    Math.abs(middle.x - (canvas.x + canvas.width / 2)),
    Math.abs(middle.y - (canvas.y + canvas.height / 2)),
  );
}

test("RT-02.9 RT-02.5 with seven others F6, Tab and Enter reach the avatars and the rest, and move the canvas", async ({
  page,
  request,
  playwright,
  server,
}) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, request, "edit");
  const teamId = await readTeamId(request);
  const people = await makeCrowd({ request, playwright }, server.origin, teamId, crowdSize);
  const userIds = new Map(
    (await readPeople(request, teamId)).map((person) => [person.email, person.user_id]),
  );
  await openOnlineShop(page);
  const crowd = [];
  for (const [personNumber, person] of people.entries()) {
    await grantLevel(
      request,
      userIds.get(person.email) ?? "",
      personNumber === 1 ? "view" : "edit",
    );
    // One after the other, so that they join in this order.
    const connection = await connectPerson(person, server.origin, onlineShopId);
    connection.tell({
      cursor: { x: 100 + 20 * personNumber, y: 100 },
      selection: ["users"],
      view: viewOf(personNumber),
    });
    crowd.push(connection);
  }
  await expect(avatars(page)).toHaveCount(5);
  const more = peopleHere(page).getByRole("button", { name: "+2 more people here" });
  await expect(more).toBeVisible();
  await expect(otherPointers(page)).toHaveCount(crowdSize);
  await expectNoAxeViolationsInBothThemes(page, "the editor with seven others");

  // With reduced motion a pointer is at its new place at once.
  const pointer = otherPointers(page).first();
  expect(await pointer.evaluate((element) => getComputedStyle(element).transitionProperty)).toBe(
    "none",
  );

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("F6");
  await expect(page.locator('[data-editor-region="top-bar"]')).toBeFocused();
  const firstAvatar = avatarNamed(page, "Person 1, editing");
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(firstAvatar).toBeFocused({ timeout: 50 });
  }).toPass({ intervals: [0], timeout: 15_000 });
  await page.keyboard.press("Tab");
  await expect(avatarNamed(page, "Person 2, viewing")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => distanceFromViewOf(page, 1)).toBeLessThanOrEqual(3);

  for (let press = 0; press < 4; press++) {
    await page.keyboard.press("Tab");
  }
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem")).toHaveCount(2);
  await expectNoAxeViolationsInBothThemes(page, "the menu of the rest", true);
  await expect(page.getByRole("menuitem", { name: /^Person 6, editing/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: /^Person 7, editing/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => distanceFromViewOf(page, 6)).toBeLessThanOrEqual(3);

  for (const { problems, leave } of crowd) {
    expect(problems).toEqual([]);
    leave();
  }
  await expect(peopleHere(page)).toHaveCount(0);
});
