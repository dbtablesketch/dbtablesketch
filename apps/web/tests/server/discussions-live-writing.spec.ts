// Writing and reading in a discussion while others work in it (RT-03.4), and a level that is lowered
// meanwhile (RT-03.6), against the real binary. The page is a member of the shop's team; `request` is
// the team's owner.
import type { APIRequestContext, Locator, Page } from "@playwright/test";

import { grantLevel, removeLevel, shareShopWithMember } from "./access-steps";
import { admin } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import {
  answerField,
  answerThroughApi,
  attachThroughApi,
  chooseInMessageMenu,
  discussedObject,
  discussionRow,
  discussionsAddress,
  discussionsPanel,
  messageShown,
  messagesShown,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  resolveThroughApi,
  startDiscussionThroughApi,
  unsentText,
} from "./discussion-steps";
import { followLiveConnection } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const orders = { kind: "table", id: "orders" } as const;
const users = { kind: "table", id: "users" } as const;
const question = "Why two totals?";
const deletedByAdmin = `${admin.name} deleted this discussion.`;

const messageList = (page: Page) =>
  discussionsPanel(page).getByRole("group", { name: "Messages", exact: true });
const newMessagesButton = (page: Page) => panelButton(page, "New messages");

const topOf = async (element: Locator) => (await element.boundingBox())!.y;

/** The page with a discussion of so many replies open, and its connection there. */
async function openForMember(page: Page, request: APIRequestContext, answerCount = 0) {
  const memberId = await shareShopWithMember(page, request, "comment");
  const threadId = await startDiscussionThroughApi(request, question, orders);
  for (let number = 1; number <= answerCount; number += 1) {
    await answerThroughApi(request, threadId, `Reason ${number}`);
  }
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openDiscussionsTab(page);
  await openDiscussion(page, question);
  return { memberId, threadId };
}

/** Selects "two" in the text "One two three", from its end to its start. */
async function selectInField(field: Locator): Promise<void> {
  await field.focus();
  await field.evaluate((element: HTMLTextAreaElement) =>
    element.setSelectionRange(4, 7, "backward"),
  );
}

const selectionOf = (field: Locator) =>
  field.evaluate((element: HTMLTextAreaElement) => ({
    text: element.value,
    start: element.selectionStart,
    end: element.selectionEnd,
    direction: element.selectionDirection,
    hasFocus: document.activeElement === element,
  }));

const selectedTwo = {
  text: "One two three",
  start: 4,
  end: 7,
  direction: "backward",
  hasFocus: true,
};

test("RT-03.4 the text, the cursor and the selection of a reply stay through every kind of event", async ({
  page,
  request,
}) => {
  const { threadId } = await openForMember(page, request);
  await answerField(page).fill("One two three");
  await selectInField(answerField(page));

  await answerThroughApi(request, threadId, "One is a copy.");
  await expect(messageShown(page, "One is a copy.")).toBeVisible();
  expect(await selectionOf(answerField(page))).toEqual(selectedTwo);

  const answer = await request.get(`${discussionsAddress}/${threadId}`);
  const { messages } = (await answer.json()) as { messages: { id: string }[] };
  const answerAddress = `${discussionsAddress}/${threadId}/messages/${messages[1]!.id}`;
  expect((await request.put(answerAddress, { data: { text: "One is a view." } })).status()).toBe(
    200,
  );
  await expect(messageShown(page, "One is a view.")).toBeVisible();
  expect(await selectionOf(answerField(page))).toEqual(selectedTwo);

  await attachThroughApi(request, threadId, users);
  await expect(discussedObject(page)).toHaveText(/users/);
  expect(await selectionOf(answerField(page))).toEqual(selectedTwo);

  await resolveThroughApi(request, threadId);
  await expect(discussionsPanel(page)).toContainText(`Resolved by ${admin.name}`);
  expect(await selectionOf(answerField(page))).toEqual(selectedTwo);

  const reopened = await request.put(`${discussionsAddress}/${threadId}/status`, {
    data: { status: "open" },
  });
  expect(reopened.status()).toBe(200);
  await expect(discussionsPanel(page)).not.toContainText("Resolved by");
  expect(await selectionOf(answerField(page))).toEqual(selectedTwo);

  expect((await request.delete(answerAddress)).status()).toBe(204);
  await expect(messagesShown(page)).toHaveCount(1);
  expect(await selectionOf(answerField(page))).toEqual(selectedTwo);

  // What is typed next takes the place of what was selected.
  await page.keyboard.type("2");
  await expect(answerField(page)).toHaveValue("One 2 three");
});

test("RT-03.4 a word of an input method goes on while others answer and delete the discussion", async ({
  page,
  request,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chromium lets a test compose a word");
  const { threadId } = await openForMember(page, request);
  const input = await page.context().newCDPSession(page);
  await answerField(page).focus();
  await input.send("Input.imeSetComposition", { text: "に", selectionStart: 1, selectionEnd: 1 });
  await answerField(page).evaluate((element) => {
    const report = window as unknown as { hasEnded: boolean };
    report.hasEnded = false;
    element.addEventListener("compositionend", () => (report.hasEnded = true));
  });
  const hasEnded = () => page.evaluate(() => (window as unknown as { hasEnded: boolean }).hasEnded);

  await answerThroughApi(request, threadId, "One is a copy.");
  await expect(messageShown(page, "One is a copy.")).toBeVisible();
  expect(await hasEnded()).toBe(false);
  expect((await request.delete(`${discussionsAddress}/${threadId}`)).status()).toBe(204);
  await expect(discussionsPanel(page)).toContainText(deletedByAdmin);
  expect(await hasEnded()).toBe(false);
  await input.send("Input.imeSetComposition", {
    text: "にほ",
    selectionStart: 2,
    selectionEnd: 2,
  });
  await input.send("Input.insertText", { text: "日本" });
  await expect(answerField(page)).toHaveValue("日本");
});

test("RT-03.4 a deleted discussion leaves the field with its text and says who deleted it", async ({
  page,
  request,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const { threadId } = await openForMember(page, request);
  await answerField(page).fill("One two three");
  await selectInField(answerField(page));
  expect((await request.delete(`${discussionsAddress}/${threadId}`)).status()).toBe(204);

  const sentence = discussionsPanel(page).getByRole("alert");
  await expect(sentence).toHaveText(deletedByAdmin);
  expect(await selectionOf(answerField(page))).toEqual(selectedTwo);
  expect(await topOf(sentence)).toBeLessThan(await topOf(answerField(page)));

  // It can be gone on with and copied, and is sent nowhere.
  const sent: string[] = [];
  page.on("request", (made) => {
    if (made.method() === "POST") {
      sent.push(made.url());
    }
  });
  await page.keyboard.type("2");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(answerField(page)).toHaveValue("One 2 three");
  await expect(panelButton(page, "Send")).toHaveCount(0);
  await panelButton(page, "Copy text").click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("One 2 three");
  expect(sent).toEqual([]);

  await panelButton(page, "Back").click();
  await expect(discussionsPanel(page)).toContainText("No open discussions.");
});

test("RT-03.4 without text a deleted discussion leaves its sentence, and the focus in the panel", async ({
  page,
  request,
}) => {
  const { threadId } = await openForMember(page, request);
  await answerField(page).focus();
  expect((await request.delete(`${discussionsAddress}/${threadId}`)).status()).toBe(204);
  await expect(discussionsPanel(page)).toContainText(deletedByAdmin);
  await expect(answerField(page)).toHaveCount(0);
  await expect(panelButton(page, "Back")).toBeFocused();
});

test("RT-03.4 at its end the open discussion follows new messages, also under a growing reply", async ({
  page,
  request,
}) => {
  const { threadId } = await openForMember(page, request, 30);
  await expect(messageShown(page, "Reason 30")).toBeInViewport();
  await answerThroughApi(request, threadId, "One more");
  await expect(messageShown(page, "One more")).toBeInViewport({ ratio: 1 });
  await answerField(page).fill("line\n".repeat(8));
  await expect(messageShown(page, "One more")).toBeInViewport({ ratio: 1 });
  await answerThroughApi(request, threadId, "And another");
  await expect(messageShown(page, "And another")).toBeInViewport({ ratio: 1 });
  await expect(newMessagesButton(page)).toHaveCount(0);
});

test("RT-03.4 a reader who is not at the end stays there, with a button that leads to what is new", async ({
  page,
  request,
}) => {
  const { threadId } = await openForMember(page, request, 40);
  const stored = await request.get(`${discussionsAddress}/${threadId}`);
  const { messages } = (await stored.json()) as { messages: { id: string }[] };
  const addressOf = (number: number) =>
    `${discussionsAddress}/${threadId}/messages/${messages[number]!.id}`;
  const readMessage = messageShown(page, "Reason 20");
  await readMessage.evaluate((message) => message.scrollIntoView({ block: "start" }));
  await expect(messageShown(page, "Reason 40")).not.toBeInViewport();
  const place = await topOf(readMessage);
  const expectSamePlace = () =>
    expect.poll(async () => Math.abs((await topOf(readMessage)) - place)).toBeLessThanOrEqual(1);
  await expect(newMessagesButton(page)).toHaveCount(0);

  await answerThroughApi(request, threadId, "One more");
  await expect(newMessagesButton(page)).toBeVisible();
  await expectSamePlace();
  await expect(messageShown(page, "One more")).not.toBeInViewport();

  // Above what is read a message grows, and another one goes.
  const longText = "Line of a long reason\n\n".repeat(10);
  expect((await request.put(addressOf(5), { data: { text: longText } })).status()).toBe(200);
  await expect(messageShown(page, "Line of a long reason")).toBeAttached();
  await expectSamePlace();
  expect((await request.delete(addressOf(6))).status()).toBe(204);
  await expect(messagesShown(page)).toHaveCount(41);
  await expectSamePlace();
  await resolveThroughApi(request, threadId);
  await expect(discussionsPanel(page)).toContainText(`Resolved by ${admin.name}`);
  await expectSamePlace();

  await newMessagesButton(page).click();
  await expect(messageShown(page, "One more")).toBeInViewport();
  await expect(newMessagesButton(page)).toHaveCount(0);
  await expect(messageList(page)).toBeFocused();
});

test("RT-03.4 a message that is being changed keeps its field, text and place", async ({
  page,
  request,
}) => {
  const { threadId } = await openForMember(page, request, 30);
  await answerThroughApi(page.request, threadId, "Mine");
  await chooseInMessageMenu(page, "Mine", "Change");
  const field = discussionsPanel(page).getByRole("textbox", { name: "Change the message" });
  await field.fill("One two three");
  await selectInField(field);
  await expect(field).toBeInViewport({ ratio: 1 });
  const place = await topOf(field);
  for (let number = 1; number <= 10; number += 1) {
    await answerThroughApi(request, threadId, `Meanwhile ${number}`);
  }
  await expect(messageShown(page, "Meanwhile 10")).toBeAttached();
  expect(await selectionOf(field)).toEqual(selectedTwo);
  expect(Math.abs((await topOf(field)) - place)).toBeLessThanOrEqual(1);
  await expect(newMessagesButton(page)).toBeVisible();
});

test("RT-03.6 at view the field goes at once and its text can be copied, at none the panel ends", async ({
  page,
  request,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const { memberId, threadId } = await openForMember(page, request);
  await answerField(page).fill("One two three");
  await answerField(page).focus();

  await grantLevel(request, memberId, "view");
  await expect(answerField(page)).toHaveCount(0, { timeout: 1_000 });
  await expect(panelButton(page, "Back")).toBeFocused();
  await expect(unsentText(page)).toContainText("One two three");
  await unsentText(page).getByRole("button", { name: "Copy text" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("One two three");
  // Somebody who may view still sees what others write.
  await answerThroughApi(request, threadId, "One is a copy.");
  await expect(messageShown(page, "One is a copy.")).toBeVisible();

  await grantLevel(request, memberId, "comment");
  await expect(answerField(page)).toHaveValue("One two three");
  await expect(unsentText(page)).toHaveCount(0);

  await removeLevel(request, memberId);
  await expect(discussionsPanel(page)).toContainText("These discussions can no longer be reached.");
  await expect(answerField(page)).toHaveCount(0);
  await expect(unsentText(page)).toContainText("One two three");
  await answerThroughApi(request, threadId, "Not for you");
  // Long enough for an event, which shows within a second.
  await page.waitForTimeout(1_000);
  await expect(messageShown(page, "Not for you")).toHaveCount(0);
  await panelButton(page, "Back").click();
  await expect(discussionRow(page, question)).toBeVisible();
});
