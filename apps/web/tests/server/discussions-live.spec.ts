// Discussions while several people have the diagram open (RT-03), against the real binary: what one
// writes shows for all, what one has read clears in their other browser, and the diagram stays as it is.
// Nobody reloads, and no page is hidden and shown again, which would read everything anew.
import type { APIRequestContext, Page } from "@playwright/test";

import { newObjectId } from "../../src/lib/core/object-ids";
import { header } from "../e2e/canvas-behavior-pages";
import { shareShopWithMember } from "./access-steps";
import { admin, member, signInPage } from "./account-steps";
import { onlineShopId, openOnlineShop, renameDiagram, storedDocument } from "./diagram-steps";
import { badgeOf, badges } from "./discussion-badge-steps";
import {
  answerThroughApi,
  attachThroughApi,
  discussedObject,
  discussionRow,
  discussionRows,
  discussionsAddress,
  discussionsPanel,
  discussionsTab,
  listTab,
  messageShown,
  messagesShown,
  openDiscussion,
  openDiscussionsTab,
  resolveThroughApi,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { followLiveConnection, keptChangeCount } from "./live-steps";
import { openForGuest, openForMemberAndAdmin } from "./presence-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";
import { cleo } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const orders = { kind: "table", id: "orders" } as const;
const users = { kind: "table", id: "users" } as const;

/** RT-03.1 and RT-03.5: from the server's answer to whoever wrote until it shows for the others. */
const atOnce = { timeout: 1_000 };

const unreadDot = (page: Page, text: string) =>
  discussionRow(page, text).locator("[data-unread-dot]");

/** All of the shop in view, so its badges are drawn, and the tab open at a list without discussions. */
async function openEmptyListBesideShop(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Shift+1");
  await expect(header(page, "orders")).toBeInViewport();
  await openDiscussionsTab(page);
  await expect(discussionsPanel(page)).toContainText("No open discussions.");
}

async function messageIds(request: APIRequestContext, threadId: string): Promise<string[]> {
  const answer = await request.get(`${discussionsAddress}/${threadId}`);
  expect(answer.status()).toBe(200);
  const { messages } = (await answer.json()) as { messages: { id: string }[] };
  return messages.map(({ id }) => id);
}

test("RT-03.1 everything that happens in a discussion shows for three people at once", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(120_000);
  const people = { page, request, browser, server };
  // The member may only view, and Cleo is a guest who may comment.
  const { adminPage } = await openForMemberAndAdmin(people, "view");
  const guestPage = await openForGuest(people);
  const readers = [page, adminPage, guestPage];
  await Promise.all(readers.map(openEmptyListBesideShop));
  const forEveryone = (expectation: (reader: Page) => Promise<void>) =>
    Promise.all(readers.map(expectation));
  const guest = guestPage.request;

  const threadId = await startDiscussionThroughApi(guest, "Why two totals?", orders);
  await forEveryone(async (reader) => {
    await expect(discussionRow(reader, "Why two totals?")).toContainText(cleo.name, atOnce);
    await expect(badgeOf(reader, "orders")).toBeVisible(atOnce);
  });
  await expect(badgeOf(page, "orders")).toHaveAccessibleName(
    "orders, 1 open discussion, 1 unread",
    atOnce,
  );
  await expect(badgeOf(guestPage, "orders")).toHaveAccessibleName("orders, 1 open discussion");
  await forEveryone((reader) => openDiscussion(reader, "Why two totals?"));

  await answerThroughApi(request, threadId, "One is a copy.");
  await forEveryone((reader) =>
    expect(messageShown(reader, "One is a copy.")).toContainText(admin.name, atOnce),
  );
  const [firstId, secondId] = await messageIds(request, threadId);

  const changed = await request.put(`${discussionsAddress}/${threadId}/messages/${secondId}`, {
    data: { text: "One is a view." },
  });
  expect(changed.status()).toBe(200);
  await forEveryone(async (reader) => {
    await expect(messageShown(reader, "One is a view.")).toContainText("edited", atOnce);
    await expect(messagesShown(reader)).toHaveCount(2);
  });

  await attachThroughApi(guest, threadId, users);
  await forEveryone(async (reader) => {
    await expect(discussedObject(reader)).toHaveText(/users/, atOnce);
    await expect(badgeOf(reader, "users")).toBeVisible(atOnce);
    await expect(badgeOf(reader, "orders")).toHaveCount(0, atOnce);
  });

  await resolveThroughApi(request, threadId);
  await forEveryone(async (reader) => {
    await expect(discussionsPanel(reader)).toContainText(`Resolved by ${admin.name}`, atOnce);
    await expect(badges(reader)).toHaveCount(0, atOnce);
  });

  const reopened = await guest.put(`${discussionsAddress}/${threadId}/status`, {
    data: { status: "open" },
  });
  expect(reopened.status()).toBe(200);
  await forEveryone(async (reader) => {
    await expect(discussionsPanel(reader)).not.toContainText("Resolved by", atOnce);
    await expect(badgeOf(reader, "users")).toBeVisible(atOnce);
  });

  // The first one keeps its place, an answer is gone.
  await answerThroughApi(request, threadId, "Then drop it.");
  const deletedFirst = await guest.delete(`${discussionsAddress}/${threadId}/messages/${firstId}`);
  expect(deletedFirst.status()).toBe(204);
  await forEveryone(async (reader) => {
    await expect(messagesShown(reader).first()).toContainText("Message deleted", atOnce);
    await expect(messagesShown(reader)).toHaveCount(3, atOnce);
  });
  const deletedAnswer = await request.delete(
    `${discussionsAddress}/${threadId}/messages/${secondId}`,
  );
  expect(deletedAnswer.status()).toBe(204);
  await forEveryone(async (reader) => {
    await expect(messageShown(reader, "One is a view.")).toHaveCount(0, atOnce);
    await expect(messageShown(reader, "Then drop it.")).toBeVisible();
  });

  expect((await request.delete(`${discussionsAddress}/${threadId}`)).status()).toBe(204);
  await forEveryone(async (reader) => {
    await expect(discussionsPanel(reader)).toContainText(
      "This discussion does not exist anymore.",
      atOnce,
    );
    await expect(badges(reader)).toHaveCount(0, atOnce);
  });
  await adminPage.context().close();
  await guestPage.context().close();
});

test("RT-03.1 the list, its tabs and the number of unread discussions follow", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  await openOnlineShop(page);
  await openEmptyListBesideShop(page);
  const first = await startDiscussionThroughApi(request, "Why two totals?", orders);
  await startDiscussionThroughApi(request, "Who is in here?", users);
  await expect(discussionRows(page)).toHaveCount(2, atOnce);
  await expect(discussionRows(page).first()).toContainText("Who is in here?");
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*2\s*unread$/, atOnce);

  // An answer puts its discussion on top.
  await answerThroughApi(request, first, "One is a copy.");
  await expect(discussionRows(page).first()).toContainText("Why two totals?", atOnce);
  await expect(discussionRows(page).first()).toContainText("1 reply");

  await resolveThroughApi(request, first);
  await expect(discussionRow(page, "Why two totals?")).toHaveCount(0, atOnce);
  await listTab(page, "Resolved").click();
  await expect(discussionRow(page, "Why two totals?")).toBeVisible();
  await answerThroughApi(request, first, "Not settled.");
  await expect(discussionRow(page, "Why two totals?")).toHaveCount(0, atOnce);
  await listTab(page, "Open").click();
  await expect(discussionRows(page).first()).toContainText("Why two totals?");

  // The list of one object has only what is about it.
  await badgeOf(page, "users").click();
  await expect(discussionRows(page)).toHaveCount(1);
  await attachThroughApi(request, first, users);
  await expect(discussionRow(page, "Why two totals?")).toBeVisible(atOnce);
  await startDiscussionThroughApi(request, "What is this for?");
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*3\s*unread$/, atOnce);
  await expect(discussionRows(page)).toHaveCount(2);
});

test("RT-03.5 what is read in one browser is read in the person's other one at once", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "view");
  const otherPage = await openVisitorPage(browser, server.origin);
  await signInPage(otherPage, member);
  for (const reader of [page, otherPage]) {
    await openOnlineShop(reader);
    await openEmptyListBesideShop(reader);
  }
  await startDiscussionThroughApi(request, "Why two totals?", orders);
  await startDiscussionThroughApi(request, "Who is in here?", users);
  for (const reader of [page, otherPage]) {
    await expect(unreadDot(reader, "Why two totals?")).toBeVisible();
    await expect(unreadDot(reader, "Who is in here?")).toBeVisible();
  }
  const otherMarks: string[] = [];
  otherPage.on("request", (sent) => {
    if (sent.method() === "PUT") {
      otherMarks.push(sent.url());
    }
  });

  const marked = page.waitForResponse((response) => response.url().endsWith("/read"));
  await openDiscussion(page, "Why two totals?");
  expect((await marked).status()).toBe(204);
  await expect(unreadDot(otherPage, "Why two totals?")).toHaveCount(0, atOnce);
  await expect(unreadDot(otherPage, "Who is in here?")).toBeVisible();
  await expect(badgeOf(otherPage, "orders")).toHaveAccessibleName(
    "orders, 1 open discussion",
    atOnce,
  );
  await expect(discussionsTab(otherPage)).toHaveAccessibleName(
    /^Discussions\s*1\s*unread$/,
    atOnce,
  );

  const list = await page.request.get(`${discussionsAddress}?status=open`);
  const { discussion_count: count } = (await list.json()) as { discussion_count: number };
  const markedAll = await page.request.put(`${discussionsAddress}/read`, {
    data: { discussion_count: count },
  });
  expect(markedAll.status()).toBe(204);
  await expect(unreadDot(otherPage, "Who is in here?")).toHaveCount(0, atOnce);
  await expect(discussionsTab(otherPage)).toHaveAccessibleName("Discussions", atOnce);
  // Being told of a mark makes none.
  expect(otherMarks).toEqual([]);
  await otherPage.context().close();
});

test("RT-03.7 a hundred events change nothing of the diagram, its undo steps and its save status", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await shareShopWithMember(page, request, "edit");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await renameDiagram(page, "Corner shop");
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText(/^saved /);
  await expect.poll(async () => (await storedDocument(page)).document.name).toBe("Corner shop");
  const undoText = async () => {
    const menu = page.getByRole("navigation", { name: "Menu" });
    await menu.getByRole("button", { name: "Edit" }).click();
    const item = page.getByRole("menuitem", { name: /^Undo/ });
    const text = await item.innerText();
    await page.keyboard.press("Escape");
    await expect(item).toHaveCount(0);
    return text;
  };
  const storedState = async () => {
    const answer = await request.get(`/api/diagrams/${onlineShopId}`);
    expect(answer.status()).toBe(200);
    return (await answer.json()) as { revision: number };
  };
  const before = { undo: await undoText(), stored: await storedState() };
  const sentCount = connection.sentBatches.length;

  const threadId = await startDiscussionThroughApi(request, "Why two totals?", orders);
  await openDiscussion(page, "Why two totals?");
  for (let round = 1; round <= 33; round += 1) {
    await answerThroughApi(request, threadId, `Reason ${round}`);
    await resolveThroughApi(request, threadId);
    await attachThroughApi(request, threadId, round % 2 === 0 ? orders : users);
  }
  await expect(messageShown(page, "Reason 33")).toBeAttached();
  await expect(discussedObject(page)).toHaveText(/users/);

  expect(await storedState()).toEqual(before.stored);
  expect(await undoText()).toBe(before.undo);
  await expect(status).toHaveText(/^saved /);
  expect(connection.sentBatches).toHaveLength(sentCount);
  expect(await keptChangeCount(page)).toBe(0);
  // The one step is still the person's to take back.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
});

test("RT-03.1 an own message is there once, in the page that sent it and in the other one", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  const threadId = await startDiscussionThroughApi(request, "Why two totals?", orders);
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");
  // The event is there before the answer to the page's own request.
  await page.route(`**${discussionsAddress}/${threadId}/messages`, async (route) => {
    const response = await route.fetch();
    await expect(messageShown(page, "One is a copy.")).toHaveCount(1);
    await route.fulfill({ response });
  });
  await discussionsPanel(page).getByRole("textbox", { name: "Reply" }).fill("One is a copy.");
  await discussionsPanel(page).getByRole("button", { name: "Send", exact: true }).click();
  await expect(discussionsPanel(page).getByRole("textbox", { name: "Reply" })).toHaveValue("");
  await expect(messagesShown(page)).toHaveCount(2);

  // Sent by the same person from elsewhere.
  const sent = await page.request.post(`${discussionsAddress}/${threadId}/messages`, {
    data: { message_id: newObjectId(), text: "Then drop it." },
  });
  expect(sent.status()).toBe(201);
  await expect(messageShown(page, "Then drop it.")).toHaveCount(1, atOnce);
  await expect(messagesShown(page)).toHaveCount(3);
});
