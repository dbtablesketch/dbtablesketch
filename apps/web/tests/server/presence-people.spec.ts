// Who else has the diagram open, in the top bar, against the real binary (RT-02.1, RT-02.5, RT-02.8).
import type { Page } from "@playwright/test";

import { boxOf, card, waitUntilStill } from "../e2e/canvas-behavior-pages";
import { viewSwitch } from "../e2e/code-mode-pages";
import { admin, member } from "./account-steps";
import { onlineShopId } from "./diagram-steps";
import {
  avatarNamed,
  avatars,
  openForGuest,
  openForMemberAndAdmin,
  outlineOf,
  wideScreen,
  zoomOf,
  selectTable,
} from "./presence-steps";
import { expect, test } from "./server-fixture";
import { cleo } from "./team-steps";

test.use({ viewport: wideScreen });

const adminEditing = `${admin.name}, editing`;

test("RT-02.1 three people see each other, with level and guest, and never themselves", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage } = await openForMemberAndAdmin(people, "view");
  const guestPage = await openForGuest(people);

  await expect(avatars(adminPage)).toHaveText(["BM", "CE"]);
  await expect(avatars(page)).toHaveText(["AA", "CE"]);
  await expect(avatars(guestPage)).toHaveText(["BM", "AA"]);

  await avatarNamed(adminPage, `${member.name}, viewing`).hover();
  await expect(adminPage.getByText("Can view", { exact: true })).toBeVisible();
  await avatarNamed(adminPage, `${cleo.name}, viewing`).hover();
  await expect(adminPage.getByText("Can comment · Guest", { exact: true })).toBeVisible();
  await expect(avatarNamed(guestPage, adminEditing)).toBeVisible();
});

test("RT-02.1 RT-02.8 somebody with two tabs is there once, and gone 2 seconds after the last one closes", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  const secondTab = await adminPage.context().newPage();
  // Only one tab of a browser edits, and the other one is here all the same.
  await secondTab.goto(`/d/${onlineShopId}`);
  await expect(secondTab.getByTestId("editor-title")).toHaveText("Online shop");
  // Their own other tab is nobody else.
  await expect(avatars(secondTab)).toHaveText(["BM"]);
  await expect(avatars(page)).toHaveText(["AA"]);

  await selectTable(adminPage, "users");
  await expect(outlineOf(page, "users")).toHaveCount(1);
  await adminPage.close();
  await expect(outlineOf(page, "users")).toHaveCount(0, { timeout: 2_000 });
  await expect(avatars(page)).toHaveText(["AA"]);
  await secondTab.close();
  await expect(avatars(page)).toHaveCount(0, { timeout: 2_000 });
});

/** The point of the diagram in the middle of the page's canvas. */
async function middleOf(page: Page): Promise<{ x: number; y: number }> {
  const canvas = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
  const users = await boxOf(card(page, "users"));
  const zoom = await zoomOf(page);
  return {
    x: Math.round((canvas.x + canvas.width / 2 - users.x) / zoom),
    y: Math.round((canvas.y + canvas.height / 2 - users.y) / zoom),
  };
}

for (const way of ["a click", "Enter"] as const) {
  test(`RT-02.5 ${way} on an avatar moves the canvas to what that person sees, once`, async ({
    page,
    request,
    browser,
    server,
  }) => {
    const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
    // The two canvases have the same size, so what the admin sees fits exactly.
    const canvas = await boxOf(adminPage.getByRole("region", { name: "Diagram canvas" }));
    await adminPage.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
    await adminPage.mouse.wheel(150, 60);
    await adminPage.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(() => zoomOf(adminPage)).not.toBeCloseTo(await zoomOf(page), 2);

    const isAtSamePlace = async () => {
      const [own, theirs] = await Promise.all([middleOf(page), middleOf(adminPage)]);
      return Math.abs(own.x - theirs.x) <= 3 && Math.abs(own.y - theirs.y) <= 3;
    };
    const avatar = avatarNamed(page, adminEditing);
    // The last place of the admin may still be on its way to this page.
    await expect(async () => {
      if (way === "Enter") {
        await avatar.focus();
        await page.keyboard.press("Enter");
      } else {
        await avatar.click();
      }
      await expect.poll(isAtSamePlace, { timeout: 1_500 }).toBe(true);
    }).toPass();
    expect(await zoomOf(page)).toBeCloseTo(await zoomOf(adminPage), 1);

    // Once: the admin goes on and the page stays.
    await waitUntilStill(card(page, "users"));
    const stayedAt = await middleOf(page);
    await adminPage.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
    await adminPage.mouse.wheel(-200, -80);
    await expect.poll(isAtSamePlace).toBe(false);
    expect(await middleOf(page)).toEqual(stayedAt);
  });
}

test("RT-02.5 an avatar shows the canvas first in Code view, and says when its person has none", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  const showView = (of: Page, view: string) =>
    viewSwitch(of).getByRole("button", { name: view, exact: true }).click();
  const canvas = page.getByRole("region", { name: "Diagram canvas" });
  await showView(page, "Code");
  await expect(canvas).toHaveCount(0);
  await avatarNamed(page, adminEditing).click();
  await expect(canvas).toBeVisible();

  const avatar = avatarNamed(page, adminEditing);
  await expect(avatar).toHaveAttribute("aria-disabled", "false");
  await showView(adminPage, "Code");
  await expect(avatar).toHaveAttribute("aria-disabled", "true");
  // The click left the mouse on it, and a tooltip opens when the mouse comes.
  await page.getByTestId("editor-title").hover();
  await avatar.hover();
  await expect(page.getByText("Not at the canvas now", { exact: true })).toBeVisible();
  await showView(adminPage, "Canvas");
  await expect(avatar).toHaveAttribute("aria-disabled", "false");
});
