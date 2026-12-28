// The others' pointers and selections on the canvas, against the real binary (RT-02.2, RT-02.3,
// RT-02.7).
import type { Page } from "@playwright/test";

import {
  card,
  columnRowOnCanvas,
  exposedLinePoint,
  header,
  note,
  selectGroup,
  uncoverLowerRightTables,
} from "../e2e/canvas-behavior-pages";
import { shareShopWithMember } from "./access-steps";
import { admin, member } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import { openShopForAdmin } from "./live-steps";
import {
  namesAt,
  openForMemberAndAdmin,
  otherPointers,
  outlineOf,
  placeOfPointer,
  pointAt,
  wideScreen,
  zoomOf,
  selectTable,
} from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: wideScreen });

/** A place in `users`, which both pages have in view. */
const placeInUsers = { x: 150, y: 120 };

async function expectPointerAt(page: Page, point: { x: number; y: number }): Promise<void> {
  // The pointer glides there, and a place on the screen is a whole pixel.
  await expect
    .poll(async () => {
      const place = await placeOfPointer(page);
      return Math.max(Math.abs(place.x - point.x), Math.abs(place.y - point.y));
    })
    .toBeLessThanOrEqual(3);
}

test("RT-02.2 a pointer is at the same place of the diagram at two zooms, with its name", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server }, "view");
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect.poll(() => zoomOf(page)).toBeLessThan((await zoomOf(adminPage)) - 0.02);

  await pointAt(adminPage, placeInUsers);
  await expect(otherPointers(page)).toHaveText(admin.name);
  await expectPointerAt(page, placeInUsers);
  await expect(otherPointers(adminPage)).toHaveCount(0);

  // Somebody who may only view is shown too, and a zoom of one's own changes no place.
  await pointAt(page, { x: 200, y: 90 });
  await expect(otherPointers(adminPage)).toHaveText(member.name);
  await expectPointerAt(adminPage, { x: 200, y: 90 });
  await adminPage.getByRole("button", { name: "Zoom in" }).click();
  await expect(otherPointers(page)).toHaveCount(0);
  await expectPointerAt(adminPage, { x: 200, y: 90 });
});

test("RT-02.2 a pointer goes when it leaves the canvas, also under a dialog", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await pointAt(adminPage, placeInUsers);
  await expect(otherPointers(page)).toHaveCount(1);
  await adminPage.getByTestId("editor-title").hover();
  await expect(otherPointers(page)).toHaveCount(0);

  await pointAt(adminPage, placeInUsers);
  await expect(otherPointers(page)).toHaveCount(1);
  await adminPage.keyboard.press("ControlOrMeta+k");
  await expect(adminPage.getByRole("dialog")).toBeVisible();
  await pointAt(adminPage, placeInUsers);
  await expect(otherPointers(page)).toHaveCount(0);
});

test("RT-02.3 what somebody selects has their outline and name, and can be selected too", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await uncoverLowerRightTables(adminPage);
  await uncoverLowerRightTables(page);

  await selectTable(adminPage, "users");
  await expect(outlineOf(page, "users")).toHaveCount(1);
  await expect(namesAt(page, "users")).toHaveText(admin.name);
  // Nobody sees an outline of their own.
  await expect(outlineOf(adminPage, "users")).toHaveCount(0);

  await columnRowOnCanvas(adminPage, "users", "users.email").click();
  await expect(outlineOf(page, "users.email")).toHaveCount(1);
  await expect(outlineOf(page, "users")).toHaveCount(0);

  await note(adminPage, "note-review-key").click();
  await expect(outlineOf(page, "note-review-key")).toHaveCount(1);
  await expect(outlineOf(page, "users.email")).toHaveCount(0);

  await selectGroup(adminPage, "accounts");
  await expect(outlineOf(page, "accounts")).toHaveCount(1);

  const lineId = "orders.user_id->users.id";
  const linePlace = await exposedLinePoint(adminPage, lineId);
  await adminPage.mouse.click(linePlace.x, linePlace.y);
  await expect(outlineOf(page, lineId)).toHaveCount(1);
  await expect(outlineOf(page, "accounts")).toHaveCount(0);

  await selectTable(adminPage, "users");
  await expect(outlineOf(page, "users")).toHaveCount(1);
  await selectTable(page, "users");
  await expect(card(page, "users").locator("[data-table-corner-mark]")).toHaveCount(4);
  await expect(namesAt(adminPage, "users")).toHaveText(member.name);
});

test("RT-02.3 an outline follows a table that is dragged and goes with one that is deleted", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await selectTable(adminPage, "orders");
  await expect(outlineOf(page, "orders")).toHaveCount(1);
  const distance = async () => {
    const [outline, table] = await Promise.all([
      outlineOf(page, "orders").boundingBox(),
      card(page, "orders").boundingBox(),
    ]);
    return { x: Math.round(outline!.x - table!.x), y: Math.round(outline!.y - table!.y) };
  };
  const before = await distance();
  const grip = (await header(page, "orders").boundingBox())!;
  await page.mouse.move(grip.x + 40, grip.y + 12);
  await page.mouse.down();
  await page.mouse.move(grip.x + 100, grip.y + 60, { steps: 6 });
  // Still held, so only this page knows of the move.
  await expect.poll(distance).toEqual(before);
  await page.mouse.up();
  await expect.poll(distance).toEqual(before);

  await selectTable(page, "orders");
  await page.keyboard.press("Delete");
  await expect(card(page, "orders")).toHaveCount(0);
  await expect(outlineOf(page, "orders")).toHaveCount(0);
});

test("RT-02.7 somebody alone tells nobody where they are, and whoever comes sees it", async ({
  page,
  request,
  browser,
  server,
}) => {
  const sentTypes: string[] = [];
  page.on("websocket", (socket) =>
    socket.on("framesent", ({ payload }) => {
      sentTypes.push((JSON.parse(String(payload)) as { type: string }).type);
    }),
  );
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  await selectTable(page, "users");
  await pointAt(page, placeInUsers);
  await expect.poll(() => sentTypes).toContain("join");
  // Several times as long as a place waits before it is sent.
  await page.waitForTimeout(500);
  expect(sentTypes).not.toContain("presence");

  const adminPage = await openShopForAdmin(browser, server.origin);
  await expect(namesAt(adminPage, "users")).toHaveText(member.name);
  expect(sentTypes).toContain("presence");
});
