// What each level may do in the Discussions tab (DS-06.2, DS-06.6) against the real binary, and what
// becomes of typed text when the level, the access or the account changes meanwhile. The page is a
// member of the shop's team; `request` is the team's owner.
import type { Page } from "@playwright/test";

import { signedOutBanner, signedOutSentences } from "../e2e/access-ended-pages";
import { grantLevel, removeLevel, shareShopWithMember } from "./access-steps";
import { admin, member, openSignUpThroughApi, setUpThroughApi, signInPage } from "./account-steps";
import { onlineShopId, onlineShopText, openOnlineShop } from "./diagram-steps";
import {
  answerField,
  answerThroughApi,
  chooseInMessageMenu,
  choicesForDiscussion,
  confirmDeleting,
  discussionRow,
  discussionsPanel,
  goBackToList,
  messageShown,
  messagesShown,
  newDiscussionField,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
  storedTexts,
  unsentText,
} from "./discussion-steps";
import { followLiveConnection } from "./live-steps";
import { makeGuest } from "./guest-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, setPageVisibility } from "./sharing-steps";
import { cleo, signUpInPage } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const viewOnly = "You can read discussions here. Ask for comment access to write.";
const menuOf = (page: Page, text: string) =>
  messageShown(page, text).getByRole("button", { name: /^Actions for the message of / });

/** The names in the menu of a message. */
async function choicesFor(page: Page, text: string): Promise<string[]> {
  await menuOf(page, text).click();
  const items = page.getByRole("menuitem");
  await expect(items.first()).toBeVisible();
  const names = (await items.allTextContents()).map((name) => name.trim());
  await page.keyboard.press("Escape");
  await expect(items).toHaveCount(0);
  return names;
}

test("DS-06.2 a guest with comment starts, answers, resolves, reopens, changes and deletes", async ({
  request,
  browser,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const created = await request.post("/api/diagrams", {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  const page = await openVisitorPage(browser, server.origin);
  await signUpInPage(page, cleo);
  await makeGuest(request, page, onlineShopId, "comment");
  const adminsThreadId = await startDiscussionThroughApi(request, "Why two totals?");
  await openOnlineShop(page);
  await openDiscussionsTab(page);

  await openDiscussion(page, "Why two totals?");
  await answerField(page).fill("One is a coppy.");
  await panelButton(page, "Send").click();
  await chooseInMessageMenu(page, "One is a coppy.", "Change");
  await discussionsPanel(page)
    .getByRole("textbox", { name: "Change the message" })
    .fill("One is a copy.");
  await panelButton(page, "Save").click();
  await expect(messageShown(page, "One is a copy.")).toContainText("edited");
  await expect(menuOf(page, "Why two totals?")).toHaveCount(0);
  expect(await storedTexts(request, adminsThreadId)).toEqual(["Why two totals?", "One is a copy."]);

  await panelButton(page, "Resolve").click();
  await expect(discussionsPanel(page)).toContainText(`Resolved by ${cleo.name}`);
  await panelButton(page, "Undo").click();
  await expect(panelButton(page, "Resolve")).toBeVisible();

  await chooseInMessageMenu(page, "One is a copy.", "Delete");
  await confirmDeleting(page, "message");
  await expect(messagesShown(page)).toHaveCount(1);

  await goBackToList(page);
  await panelButton(page, "New discussion").click();
  await newDiscussionField(page).fill("Is this one mine?");
  await panelButton(page, "Send").click();
  await expect(messageShown(page, "Is this one mine?")).toContainText(cleo.name);

  const saved = await page.request.put(`/api/diagrams/${onlineShopId}?base_revision=1`, {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(saved.status()).toBe(403);
  await page.context().close();
});

test("DS-06.6 with view discussions can only be read", async ({ page, request }) => {
  await shareShopWithMember(page, request, "view");
  await startDiscussionThroughApi(request, "Why two totals?");
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await expect(discussionsPanel(page)).toContainText(viewOnly);
  await expect(panelButton(page, "New discussion")).toHaveCount(0);
  await openDiscussion(page, "Why two totals?");
  await expect(discussionsPanel(page)).toContainText(viewOnly);
  await expect(discussionsPanel(page).getByRole("textbox")).toHaveCount(0);
  await expect(panelButton(page, "Resolve")).toHaveCount(0);
  await expect(panelButton(page, "Discussion actions")).toHaveCount(0);
  await expect(menuOf(page, "Why two totals?")).toHaveCount(0);
});

test("DS-06.6 with comment only one's own messages have a menu, with edit all can be deleted", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "comment");
  const adminsThreadId = await startDiscussionThroughApi(request, "Why two totals?");
  await answerThroughApi(page.request, adminsThreadId, "One is a copy.");
  await startDiscussionThroughApi(page.request, "Is this one mine?");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openDiscussionsTab(page);
  await expect(panelButton(page, "New discussion")).toBeVisible();

  await openDiscussion(page, "Is this one mine?");
  await expect(panelButton(page, "Discussion actions")).toBeVisible();
  await goBackToList(page);
  await openDiscussion(page, "Why two totals?");
  await expect(answerField(page)).toBeVisible();
  await expect(panelButton(page, "Resolve")).toBeVisible();
  expect(await choicesForDiscussion(page)).toEqual(["Attach to another object"]);
  await expect(menuOf(page, "Why two totals?")).toHaveCount(0);
  expect(await choicesFor(page, "One is a copy.")).toEqual(["Change", "Delete"]);

  await grantLevel(request, memberId, "edit");
  await expect
    .poll(() => choicesForDiscussion(page))
    .toEqual(["Attach to another object", "Delete discussion"]);
  expect(await choicesFor(page, "Why two totals?")).toEqual(["Delete"]);
  expect(await choicesFor(page, "One is a copy.")).toEqual(["Change", "Delete"]);
  await panelButton(page, "Discussion actions").click();
  await page.getByRole("menuitem", { name: "Delete discussion" }).click();
  await confirmDeleting(page, "discussion");
  await expect(discussionRow(page, "Is this one mine?")).toBeVisible();
  await expect(discussionRow(page, "Why two totals?")).toHaveCount(0);
});

test("DS-06.4 a discussion that somebody answered meanwhile is not deleted, and says why", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  const threadId = await startDiscussionThroughApi(page.request, "Is this one mine?");
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await openDiscussion(page, "Is this one mine?");
  await panelButton(page, "Discussion actions").click();
  await page.getByRole("menuitem", { name: "Delete discussion" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete this discussion?" });
  // The answer comes in while the page asks, and the menu would not offer it any more.
  await answerThroughApi(request, threadId, "Ours.");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog.getByRole("alert")).not.toBeEmpty();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(messageShown(page, "Ours.")).toBeVisible();
  expect(await choicesForDiscussion(page)).toEqual(["Attach to another object"]);
  expect(await storedTexts(request, threadId)).toEqual(["Is this one mine?", "Ours."]);
});

test("DS-06.6 a level that is lowered while somebody writes keeps the text, and gives it back", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "comment");
  await startDiscussionThroughApi(request, "Why two totals?");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openDiscussionsTab(page);
  await panelButton(page, "New discussion").click();
  await newDiscussionField(page).fill("A question of mine");
  await panelButton(page, "Back").click();
  await openDiscussion(page, "Why two totals?");
  await answerField(page).fill("One is a copy.");

  await grantLevel(request, memberId, "view");
  await expect(answerField(page)).toHaveCount(0);
  await expect(discussionsPanel(page)).toContainText(viewOnly);
  await expect(unsentText(page)).toContainText("One is a copy.");
  await expect(unsentText(page).getByRole("button", { name: "Copy text" })).toBeVisible();
  await goBackToList(page);
  await expect(unsentText(page)).toContainText("A question of mine");

  await grantLevel(request, memberId, "comment");
  await expect(unsentText(page)).toHaveCount(0);
  await openDiscussion(page, "Why two totals?");
  await expect(answerField(page)).toHaveValue("One is a copy.");
});

test("DS-06.6 when the access ends the panel says so and keeps the text", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "comment");
  await startDiscussionThroughApi(request, "Why two totals?");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");
  await answerField(page).fill("One is a copy.");

  await removeLevel(request, memberId);
  await expect(discussionsPanel(page)).toContainText("These discussions can no longer be reached.");
  await expect(answerField(page)).toHaveCount(0);
  await expect(unsentText(page)).toContainText("One is a copy.");
  // Coming back to the page reads nothing, so what shows stays.
  await setPageVisibility(page, "visible");
  await expect(messageShown(page, "Why two totals?")).toBeVisible();
});

test("RT-04.4 another account that signs in sends nothing of what was typed, and Reload asks first", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  const threadId = await startDiscussionThroughApi(page.request, "Is this one mine?");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openDiscussionsTab(page);
  await openDiscussion(page, "Is this one mine?");
  await answerField(page).fill(`Yes, says ${member.name}.`);

  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);
  await expect(signedOutBanner(page)).toContainText(signedOutSentences.signedOut);
  await signInPage(page, admin);
  await setPageVisibility(page, "visible");
  await expect(signedOutBanner(page)).toContainText(signedOutSentences.otherAccount);
  await expect(answerField(page)).toHaveCount(0);
  await expect(discussionsPanel(page)).toContainText("Reload to take part here.");
  await expect(unsentText(page)).toContainText(`Yes, says ${member.name}.`);
  await expect(menuOf(page, "Is this one mine?")).toHaveCount(0);

  const reload = signedOutBanner(page).getByRole("button", { name: "Reload" });
  const question = page.getByRole("dialog", { name: "Leave without sending?" });
  await reload.click();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(unsentText(page)).toBeVisible();
  await reload.click();
  await question.getByRole("button", { name: "Leave" }).click();
  await expect(signedOutBanner(page)).toHaveCount(0);

  // The admin's own panel: the member's message can be deleted, never changed.
  await openDiscussion(page, "Is this one mine?");
  await expect(answerField(page)).toHaveValue("");
  expect(await choicesFor(page, "Is this one mine?")).toEqual(["Delete"]);
  expect(await storedTexts(request, threadId)).toEqual(["Is this one mine?"]);
});
