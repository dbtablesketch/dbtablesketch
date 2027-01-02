// Following somebody who presents, or who has something else than the canvas in front of them, against
// the real binary (RT-08.4, RT-08.5).
import type { Page } from "@playwright/test";

import { card, waitUntilStill } from "../e2e/canvas-behavior-pages";
import { canvasViewport } from "../e2e/canvas-diagrams";
import { showView } from "../e2e/code-mode-pages";
import { admin, member } from "./account-steps";
import {
  canvasRegion,
  expectWhollyInView,
  follow,
  followersCount,
  frame,
  pan,
  present,
  presentationBar,
  visibleRectangle,
} from "./follow-steps";
import { openForMemberAndAdmin, wideScreen } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: wideScreen });

const adminEditing = `${admin.name}, editing`;
const stopButton = (page: Page) =>
  presentationBar(page).getByRole("button", { name: "Stop presenting" });
const drawings = (page: Page) => page.locator("[data-presentation-drawings] [data-drawing]");

async function drawDot(page: Page): Promise<void> {
  await presentationBar(page).getByRole("radio", { name: "Pen", exact: true }).click();
  const canvas = (await canvasRegion(page).boundingBox())!;
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + 200);
  await expect(drawings(page)).toHaveCount(1);
}

test("RT-08.4 the follower presents while the leader does, with the leader's view, and goes back", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await follow(page, adminEditing, admin.name);
  await present(adminPage);
  await expect(presentationBar(page)).toBeVisible();
  await expect(frame(page)).toContainText(`Following ${admin.name}`);
  await expectWhollyInView(adminPage, page);
  await pan(adminPage, -160, -60);
  await expectWhollyInView(adminPage, page);
  // Drawing goes on while following.
  await drawDot(page);
  await expect(frame(page)).toBeVisible();
  // A drawing held at the view's edge scrolls the view, which does not end following either (RT-08.3).
  const canvas = (await canvasRegion(page).boundingBox())!;
  const middleY = canvas.y + canvas.height / 2;
  const before = await canvasViewport(page);
  await page.mouse.move(canvas.x + canvas.width / 2, middleY);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width - 10, middleY, { steps: 4 });
  await expect.poll(async () => (await canvasViewport(page)).x).toBeLessThan(before.x - 100);
  await page.mouse.up();
  await expect(frame(page)).toBeVisible();

  await stopButton(adminPage).click();
  await expect(presentationBar(page)).toHaveCount(0);
  await expect(drawings(page)).toHaveCount(0);
  await expect(frame(page)).toContainText(`Following ${admin.name}`);
  await expectWhollyInView(adminPage, page);
});

test("RT-08.4 following somebody who presents already begins with presenting, and Escape leaves both", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await present(adminPage);
  const ways: Record<string, () => Promise<void>> = {
    escape: () => page.keyboard.press("Escape"),
    stopPresenting: () => stopButton(page).click(),
  };
  for (const [way, leave] of Object.entries(ways)) {
    await follow(page, adminEditing, admin.name);
    await expect(presentationBar(page), way).toBeVisible();
    await leave();
    await expect(presentationBar(page), way).toHaveCount(0);
    await expect(frame(page), way).toHaveCount(0);
  }
  await expect(presentationBar(adminPage)).toBeVisible();
});

test("RT-08.4 after Stop in the frame the follower goes on presenting alone", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await follow(page, adminEditing, admin.name);
  await present(adminPage);
  await expect(presentationBar(page)).toBeVisible();
  await drawDot(page);
  await frame(page)
    .getByRole("button", { name: `Stop following ${admin.name}` })
    .click();
  await expect(frame(page)).toHaveCount(0);
  await expect(followersCount(adminPage)).toHaveCount(0);
  await stopButton(adminPage).click();
  await expect(presentationBar(adminPage)).toHaveCount(0);
  // Longer than the news of it takes.
  await page.waitForTimeout(1000);
  await expect(presentationBar(page)).toBeVisible();
  await expect(drawings(page)).toHaveCount(1);
});

test("RT-08.4 the canvas stays, and the frame says where the leader is", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await follow(page, adminEditing, admin.name);
  await expectWhollyInView(adminPage, page);
  await waitUntilStill(card(page, "users"));
  const stayedAt = await visibleRectangle(page);

  // Without a cursor in it.
  await showView(adminPage, "Code");
  await expect(frame(page)).toContainText("In the code now");
  expect(await visibleRectangle(page)).toEqual(stayedAt);
  await showView(adminPage, "Canvas");
  await expect(frame(page)).not.toContainText("In the code now");

  await adminPage.getByRole("banner").getByRole("link", { name: "Docs", exact: true }).click();
  await expect(frame(page)).toContainText("In the docs now");
  await expect(card(page, "users")).toBeVisible();
  await adminPage.goBack();
  await expect(frame(page)).not.toContainText("In the docs now");
  await pan(adminPage, -120, -40);
  await expectWhollyInView(adminPage, page);
});

test("RT-08.5 the leader sees how many follow, in the top bar and while presenting", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await expect(followersCount(adminPage)).toHaveCount(0);
  await follow(page, adminEditing, admin.name);
  const label = `1 person follows you: ${member.name}`;
  await expect(adminPage.getByRole("button", { name: label })).toHaveText("1");
  await present(adminPage);
  const countInBar = presentationBar(adminPage).getByRole("button", { name: label });
  await expect(countInBar).toHaveText("1");
  await countInBar.hover();
  await expect(presentationBar(adminPage).locator("[data-slot=tooltip-content]")).toContainText(
    member.name,
  );
  await expect(presentationBar(page)).toBeVisible();
  await expect(followersCount(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(followersCount(adminPage)).toHaveCount(0);
});
