// Access and sessions that change while the editor is connected (RT-04.3, RT-04.4), against the real
// binary. The page is a member of the shop's team; `request` is the team's owner, who changes the level.
// Nothing here waits for the server's check every 30 seconds.
import type { APIRequestContext, Page } from "@playwright/test";

import {
  accessEndedBanner,
  endedSentences,
  signedOutBanner,
  signedOutSentences,
} from "../e2e/access-ended-pages";
import { accessDialog, openManageAccess, shareButton, toastText } from "../e2e/manage-access-pages";
import { expectLevelBadge, levelBadge } from "../e2e/read-only-editor-pages";
import { shareMessages } from "../../src/lib/i18n/share-messages";
import { grantLevel, removeLevel, shareShopWithMember, type Level } from "./access-steps";
import { admin, member } from "./account-steps";
import { onlineShopId, openOnlineShop, renameDiagram, storedDiagram } from "./diagram-steps";
import { followLiveConnection, recordWholeSaves, type FollowedConnection } from "./live-steps";
import { expect, test } from "./server-fixture";
import { setPageVisibility, setVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const title = (page: Page) => page.getByTestId("editor-title");
const status = (page: Page) => page.getByTestId("saved-state");
const tableTool = (page: Page) =>
  page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true });

/** Opens the shop as a member with this level, and waits until it is live. */
async function openLiveShop(
  page: Page,
  request: APIRequestContext,
  level: Level,
): Promise<{ memberId: string; connection: FollowedConnection }> {
  const memberId = await shareShopWithMember(page, request, level);
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  return { memberId, connection };
}

/** Changes the name after the level went and before the page hears of that. */
async function renameWhileBeingLowered(
  page: Page,
  request: APIRequestContext,
): Promise<{ memberId: string; connection: FollowedConnection }> {
  const { memberId, connection } = await openLiveShop(page, request, "edit");
  connection.holdAnswers();
  await grantLevel(request, memberId, "view");
  await renameDiagram(page, "Corner shop");
  await expect.poll(() => connection.sentBatches.length).toBe(1);
  await expect.poll(() => connection.hasEveryAnswer()).toBe(true);
  connection.releaseAnswers();

  await expect(accessEndedBanner(page)).toContainText(endedSentences.lowered);
  await expect(accessEndedBanner(page)).toContainText("were not saved");
  await expect(title(page)).toHaveText("Corner shop");
  await expect(status(page)).toHaveText("not saved");
  expect((await storedDiagram(page)).name).toBe("Online shop");
  return { memberId, connection };
}

test("RT-04.3 a lower level turns the editor read-only at once, and edit gives it back", async ({
  page,
  request,
}) => {
  const { memberId } = await openLiveShop(page, request, "edit");
  const wholeSaves = recordWholeSaves(page);
  for (const [level, words] of [
    ["view", "View only"],
    ["comment", "Can comment"],
  ] as const) {
    await grantLevel(request, memberId, level);
    await expect(accessEndedBanner(page)).toContainText(endedSentences.lowered);
    // Everything was saved, so nothing is said to be only on this screen.
    await expect(accessEndedBanner(page)).not.toContainText("were not saved");
    await expectLevelBadge(page, words);
    await expect(tableTool(page)).toBeDisabled();
  }

  await grantLevel(request, memberId, "edit");
  await expect(accessEndedBanner(page)).toHaveCount(0);
  await expect(levelBadge(page)).toHaveCount(0);
  await expect(tableTool(page)).toBeEnabled();
  await renameDiagram(page, "Corner shop");
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  await expect(status(page)).toHaveText(/^saved /);
  expect(wholeSaves).toEqual([]);
});

test("RT-04.3 somebody who could only look can edit without a reload", async ({
  page,
  request,
}) => {
  const { memberId } = await openLiveShop(page, request, "view");
  await expectLevelBadge(page, "View only");
  await grantLevel(request, memberId, "edit");
  await expect(levelBadge(page)).toHaveCount(0);
  await renameDiagram(page, "Corner shop");
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  await expect(accessEndedBanner(page)).toHaveCount(0);
});

test("RT-04.3 a change that came too late stays on the screen, and is saved with edit again", async ({
  page,
  request,
}) => {
  const { memberId } = await renameWhileBeingLowered(page, request);
  await grantLevel(request, memberId, "edit");
  await expect(accessEndedBanner(page)).toHaveCount(0);
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  await expect(status(page)).toHaveText(/^saved /);
});

test("RT-04.3 a change that came too late can be exported and kept as a copy", async ({
  page,
  request,
}) => {
  await renameWhileBeingLowered(page, request);
  await accessEndedBanner(page).getByRole("button", { name: "Export" }).click();
  await expect(page.getByRole("dialog", { name: /Export/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await accessEndedBanner(page).getByRole("button", { name: "Save as a copy" }).click();
  await expect(title(page)).toHaveText("Copy of Corner shop");
  await expect(accessEndedBanner(page)).toHaveCount(0);
  expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });
});

test("RT-04.3 with no level left the editor says so and keeps what it shows", async ({
  page,
  request,
}) => {
  const { memberId } = await openLiveShop(page, request, "edit");
  await removeLevel(request, memberId);
  await expect(accessEndedBanner(page)).toContainText(endedSentences.gone);
  await expect(shareButton(page)).toHaveCount(0);
  await expect(tableTool(page)).toBeDisabled();
  await expect(title(page)).toHaveText("Online shop");
});

test("RT-04.3 a deleted diagram is said to be deleted, and can be kept as a copy", async ({
  page,
  request,
}) => {
  await openLiveShop(page, request, "edit");
  const deleted = await request.delete(`/api/diagrams/${onlineShopId}`);
  expect(deleted.status()).toBe(204);
  await expect(accessEndedBanner(page)).toContainText(endedSentences.deleted);
  await expect(tableTool(page)).toBeDisabled();
  await accessEndedBanner(page).getByRole("button", { name: "Save as a copy" }).click();
  await expect(title(page)).toHaveText("Copy of Online shop");
  await expect(accessEndedBanner(page)).toHaveCount(0);
});

test("RT-04.3 Manage access closes when somebody else ends the right to it", async ({
  page,
  request,
}) => {
  const { memberId } = await openLiveShop(page, request, "admin");
  await openManageAccess(page);
  await grantLevel(request, memberId, "edit");
  await expect(accessDialog(page)).toHaveCount(0);
  await expect(toastText(page, "You can no longer manage access to this diagram.")).toHaveCount(1);
  await expect(accessEndedBanner(page)).toHaveCount(0);
  await expect(tableTool(page)).toBeEnabled();
});

test("a diagram made public or private elsewhere shows it without a reload", async ({
  page,
  request,
}) => {
  await openLiveShop(page, request, "edit");
  // Only the word for somebody who may not manage access.
  const badge = page.getByRole("banner").getByRole("img", { name: shareMessages.publicOnly });
  await expect(badge).toHaveCount(0);
  await setVisibility(request, "public");
  await expect(badge).toBeVisible();
  await setVisibility(request, "private");
  await expect(badge).toHaveCount(0);
});

/** Signs the page's browser out in another tab, changes the name and opens Sign in. */
async function changeWhileSignedOut(page: Page): Promise<Page> {
  const signedOut = await page.request.post("/api/auth/sign-out");
  expect(signedOut.ok()).toBe(true);
  await expect(signedOutBanner(page)).toContainText(signedOutSentences.signedOut);
  await renameDiagram(page, "Corner shop");
  await expect(signedOutBanner(page)).toContainText("are saved once you sign in again");
  const [signInPage] = await Promise.all([
    page.waitForEvent("popup"),
    signedOutBanner(page).getByRole("link", { name: "Sign in" }).click(),
  ]);
  return signInPage;
}

async function signInAs(signInPage: Page, person: { email: string; password: string }) {
  await signInPage.getByLabel("Email").fill(person.email);
  await signInPage.getByLabel("Password").fill(person.password);
  await signInPage.keyboard.press("Enter");
  await expect(signInPage).not.toHaveURL(/\/login/);
  await signInPage.close();
}

test("RT-04.4 signed out, the changes wait until the same account signs in", async ({
  page,
  request,
}) => {
  await openLiveShop(page, request, "edit");
  const signInPage = await changeWhileSignedOut(page);
  // Coming back without having signed in changes nothing.
  await setPageVisibility(page, "visible");
  await expect(signedOutBanner(page)).toContainText(signedOutSentences.signedOut);

  await signInAs(signInPage, member);
  await setPageVisibility(page, "visible");
  await expect(signedOutBanner(page)).toHaveCount(0);
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  await expect(status(page)).toHaveText(/^saved /);
});

for (const choice of ["Reload", "Save as a copy"] as const) {
  test(`RT-04.4 another account sends nothing of theirs and has ${choice}`, async ({
    page,
    request,
  }) => {
    await openLiveShop(page, request, "edit");
    await signInAs(await changeWhileSignedOut(page), admin);
    await setPageVisibility(page, "visible");
    await expect(signedOutBanner(page)).toContainText(signedOutSentences.otherAccount);
    await expect(title(page)).toHaveText("Corner shop");
    expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });

    await signedOutBanner(page).getByRole("button", { name: choice }).click();
    await expect(title(page)).toHaveText(
      choice === "Reload" ? "Online shop" : "Copy of Corner shop",
    );
    await expect(signedOutBanner(page)).toHaveCount(0);
    expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });
  });
}
