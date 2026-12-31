// The photo of who started a canvas thread, in its pin and in its bubble (AC-07.6, DS-12.1), against the
// real binary. The page is a member of the shop's team, `request` is the team's owner.
import { shareShopWithMember } from "./access-steps";
import { admin, member } from "./account-steps";
import {
  bubbleMessage,
  openPin,
  pinNamed,
  startCanvasThreadThroughApi,
} from "./canvas-thread-steps";
import { openWholeShop, orders } from "./discussed-shop";
import { resolveThroughApi } from "./discussion-steps";
import { expectPhoto, setPhotoThroughApi } from "./profile-photo-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test("DS-12.1 AC-07.6 a pin and its bubble show the photo of who started the thread, and the initials without one", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  await openWholeShop(page);
  const photoId = await setPhotoThroughApi(page, page.request, "#be185d");
  const withPhoto = { x: 60, y: 80 };
  const withoutPhoto = { x: 200, y: 80 };
  const threadId = await startCanvasThreadThroughApi(
    page.request,
    "Why two totals?",
    orders,
    withPhoto,
  );
  await startCanvasThreadThroughApi(request, "Is this one old?", orders, withoutPhoto);

  await openWholeShop(page);
  const memberPin = pinNamed(page, new RegExp(`^Thread by ${member.name} about table orders`));
  const adminPin = pinNamed(page, new RegExp(`^Thread by ${admin.name} about table orders`));
  await expectPhoto(memberPin, photoId);
  await expect(adminPin).toBeVisible();
  await expect(adminPin.locator("img")).toHaveCount(0);
  await expect(adminPin.locator("[data-pin-text]")).toHaveText("AA");

  await openPin(page, new RegExp(`^Thread by ${member.name}`));
  await expectPhoto(bubbleMessage(page, "Why two totals?"), photoId);
  await page.keyboard.press("Escape");
  await resolveThroughApi(request, threadId);
  await expect(memberPin.locator("[data-resolved-sign]")).toBeVisible();
  await expectPhoto(memberPin, photoId);
});

test("DS-12.1 AC-07.6 a photo that cannot be loaded leaves the initials in the pin", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  await openWholeShop(page);
  await setPhotoThroughApi(page, page.request, "#be185d");
  await page.route("**/api/avatars/*", (route) => route.abort());
  await startCanvasThreadThroughApi(page.request, "Why two totals?", orders, { x: 60, y: 80 });

  const pin = pinNamed(page, new RegExp(`^Thread by ${member.name} about table orders`));
  await expect(pin.locator("[data-pin-photo]")).toHaveCount(1);
  await expect(pin.locator("img")).toHaveCount(0);
  await expect(pin.locator("[data-pin-text]")).toHaveText("BM");
});
