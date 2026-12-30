// Who can follow and be followed, and that nobody follows in a circle, against the real binary (RT-08.5,
// RT-08.6).
import type { Page } from "@playwright/test";

import { blogFile, blogFileText, dropFile } from "../e2e/diagram-files";
import { paletteOptions, searchInPalette } from "../e2e/switch-diagram-pages";
import { admin, member } from "./account-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { expectWhollyInView, follow, followersCount, frame, pan } from "./follow-steps";
import { refuseLiveConnections } from "./live-steps";
import {
  avatarNamed,
  openForGuest,
  openForMemberAndAdmin,
  peopleHere,
  wideScreen,
} from "./presence-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";
import { cleo } from "./team-steps";

test.use({ viewport: wideScreen });

const adminEditing = `${admin.name}, editing`;
const memberEditing = `${member.name}, editing`;
const memberViewing = `${member.name}, viewing`;
const guestViewing = `${cleo.name}, viewing`;

test("RT-08.5 two people never follow each other, also not around a third", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage } = await openForMemberAndAdmin(people);
  const guestPage = await openForGuest(people);
  await follow(page, adminEditing, admin.name);
  await follow(guestPage, memberEditing, member.name);

  await expect(avatarNamed(adminPage, memberEditing)).toHaveAttribute("aria-disabled", "true");
  await expect(avatarNamed(adminPage, guestViewing)).toHaveAttribute("aria-disabled", "true");
  await avatarNamed(adminPage, memberEditing).hover();
  await expect(adminPage.getByText("Follows you", { exact: true })).toBeVisible();
  await avatarNamed(adminPage, guestViewing).hover();
  await expect(adminPage.getByText(`Follows ${member.name}, who follows you`)).toBeVisible();
  // `click` would wait for a button that is not disabled.
  await avatarNamed(adminPage, memberEditing).dispatchEvent("click");
  await expect(frame(adminPage)).toHaveCount(0);
  await searchInPalette(adminPage, "Follow");
  await expect(paletteOptions(adminPage).filter({ hasText: member.name })).toHaveCount(0);
  await adminPage.keyboard.press("Escape");
  // Only the one who follows directly counts.
  await expect(followersCount(adminPage)).toHaveText("1");

  await page.keyboard.press("Escape");
  await expect(frame(page)).toHaveCount(0);
  await expect(avatarNamed(adminPage, memberEditing)).toHaveAttribute("aria-disabled", "false");
  await follow(adminPage, memberEditing, member.name);
  await expect(followersCount(page)).toHaveText("2");
});

test("RT-08.6 a viewer and a guest follow and are followed", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage } = await openForMemberAndAdmin(people, "view");
  const guestPage = await openForGuest(people);
  const pairs: { leader: Page; follower: Page; accessibleName: string; name: string }[] = [
    { leader: adminPage, follower: page, accessibleName: adminEditing, name: admin.name },
    { leader: page, follower: guestPage, accessibleName: memberViewing, name: member.name },
  ];
  for (const { leader, follower, accessibleName, name } of pairs) {
    await follow(follower, accessibleName, name);
    await pan(leader, -120, -50);
    await expectWhollyInView(leader, follower);
    await follower.keyboard.press("Escape");
    await expect(frame(follower)).toHaveCount(0);
  }
  await follow(adminPage, guestViewing, cleo.name);
  await pan(guestPage, -90, -30);
  await expectWhollyInView(guestPage, adminPage);
});

/** The page has nobody to follow, also not in its command palette when it has one. */
async function expectNoFollowing(page: Page, hasPalette: boolean): Promise<void> {
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
  await expect(peopleHere(page)).toHaveCount(0);
  await expect(frame(page)).toHaveCount(0);
  await expect(followersCount(page)).toHaveCount(0);
  if (hasPalette) {
    await searchInPalette(page, "Follow");
    await expect(paletteOptions(page).filter({ hasText: /^Follow/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
  }
}

test("RT-08.6 the shared view, the embed, /draw and an editor without a live connection have none of it", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await openOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitorPage = await openVisitorPage(browser, server.origin);
  for (const address of [`/s/${shareId}`, `/embed/${shareId}`]) {
    await visitorPage.goto(address);
    await expectNoFollowing(visitorPage, false);
  }
  await visitorPage.goto("/draw");
  await dropFile(visitorPage, { name: blogFile.name, text: blogFileText });
  await expectNoFollowing(visitorPage, true);
  await refuseLiveConnections(page);
  await openOnlineShop(page);
  await expectNoFollowing(page, true);
});
