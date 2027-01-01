// The whole way with the keyboard for everything but the drawing itself, against the real binary (RT-08,
// RT-09): follow, present along, share, draw and stop, with axe in both themes on both pages.
import type { Locator, Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { admin, member } from "./account-steps";
import { barButton, draw, othersDrawings, ownDrawings, shareToggle } from "./draw-together-steps";
import { followersCount, frame, presentationBar } from "./follow-steps";
import { avatarNamed, openForMemberAndAdmin, screenPointOf, wideScreen } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: wideScreen });

/** Reaches the target with Tab, as somebody without a mouse does, and presses Enter on it. */
async function enterOn(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  const hasFocus = () => target.evaluate((element) => element === document.activeElement);
  for (let pressCount = 0; pressCount < 100 && !(await hasFocus()); pressCount += 1) {
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
  await page.keyboard.press("Enter");
}

const toolNamed = (page: Page, name: string) =>
  presentationBar(page).getByRole("radio", { name, exact: true });

/** Looks like HTML, and would run if it were taken for it. */
const textLikeHtml = '<img src="none" onerror="window.hasRunText = true"><b>bold</b>';

test("RT-08.1 RT-08.4 RT-09.1 RT-09.2 RT-09.6 following, presenting along, sharing and stopping work by keyboard and pass axe", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(120_000);
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await enterOn(page, avatarNamed(page, `${admin.name}, editing`));
  await expect(frame(page)).toContainText(`Following ${admin.name}`);
  await expect(followersCount(adminPage)).toHaveText("1");
  await expectNoAxeViolationsInBothThemes(page, "following on a server");
  await expectNoAxeViolationsInBothThemes(adminPage, "being followed on a server");

  await enterOn(adminPage, adminPage.getByRole("button", { name: "Present", exact: true }));
  await expect(presentationBar(page)).toBeVisible();
  for (const somebody of [adminPage, page]) {
    await enterOn(somebody, shareToggle(somebody));
    await expect(shareToggle(somebody)).toHaveAttribute("aria-pressed", "true");
  }
  await enterOn(adminPage, toolNamed(adminPage, "Text"));
  const textPlace = await screenPointOf(adminPage, { x: 420, y: 300 });
  await adminPage.mouse.click(textPlace.x, textPlace.y);
  await adminPage.keyboard.type(textLikeHtml);
  await adminPage.keyboard.press("Enter");
  await enterOn(page, toolNamed(page, "Pen"));
  await draw(page, [
    { x: 420, y: 480 },
    { x: 560, y: 520 },
  ]);

  await expect(othersDrawings(page)).toHaveText([textLikeHtml]);
  await expect(page.locator("[data-others-drawings]").locator("img, b")).toHaveCount(0);
  expect(await page.evaluate(() => "hasRunText" in window)).toBe(false);
  await expect(othersDrawings(adminPage)).toHaveCount(1);
  await expectNoAxeViolationsInBothThemes(page, "following and sharing drawings");
  await expectNoAxeViolationsInBothThemes(adminPage, "leading and sharing drawings");

  await enterOn(page, barButton(page, "Undo drawing"));
  await expect(othersDrawings(adminPage)).toHaveCount(0);
  await enterOn(page, shareToggle(page));
  await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "false");
  await expect(presentationBar(adminPage).locator("[data-sharers-announcement]")).toHaveText(
    `${member.name} stopped sharing drawings.`,
  );
  await enterOn(adminPage, barButton(adminPage, "Stop presenting"));
  await expect(presentationBar(page)).toHaveCount(0);
  await expect(ownDrawings(page)).toHaveCount(0);
  await expect(frame(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(frame(page)).toHaveCount(0);
  await expect(followersCount(adminPage)).toHaveCount(0);
});
