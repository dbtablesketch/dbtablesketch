// Writing in the Discussions tab of the editor against the real binary: sending and what happens when
// it fails (DS-01.6), changing and deleting (DS-06.5), and leaving with text that was not sent.
import type { Page, Route } from "@playwright/test";

import { signInPage, admin } from "./account-steps";
import { openOnlineShopFromServer, storedDiagram } from "./diagram-steps";
import {
  answerField,
  answerThroughApi,
  chooseInMessageMenu,
  confirmDeleting,
  discussedObject,
  discussionRow,
  discussionRows,
  discussionsAddress,
  discussionsPanel,
  messageShown,
  messagesShown,
  newDiscussionField,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
  storedDiscussionIds,
  storedTexts,
} from "./discussion-steps";
import { followLiveConnection, recordWholeSaves } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const status = (page: Page) => page.getByTestId("saved-state");
const problem = (page: Page) => discussionsPanel(page).getByRole("alert");
const changeField = (page: Page) =>
  discussionsPanel(page).getByRole("textbox", { name: "Change the message" });

/** The bodies of the messages the page sends from now on, answered or not. */
function recordSentMessages(page: Page): Record<string, unknown>[] {
  const bodies: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/discussions")) {
      bodies.push(request.postDataJSON() as Record<string, unknown>);
    }
  });
  return bodies;
}

/** Lets the next message that is sent fail in this way; reading goes on. */
async function failNextMessage(page: Page, fail: (route: Route) => Promise<void>): Promise<void> {
  let hasFailed = false;
  await page.route("**/discussions/**", async (route) => {
    if (hasFailed || route.request().method() !== "POST") {
      await route.fallback();
      return;
    }
    hasFailed = true;
    await fail(route);
  });
}

const answerWithError = (errorStatus: number, code: string, message: string) => (route: Route) =>
  route.fulfill({ status: errorStatus, json: { error: { code, message } } });

test("DS-02.1 DS-01.3 a discussion is started and answered, and the diagram stays saved", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const wholeSaves = recordWholeSaves(page);
  await openDiscussionsTab(page);
  await panelButton(page, "New discussion").click();
  await newDiscussionField(page).fill("Do we need **every** table?");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(messageShown(page, "Do we need every table?").locator("strong")).toHaveText("every");
  await expect(panelButton(page, "Back")).toBeFocused();

  for (const text of ["I think so.", "Then we keep them."]) {
    await answerField(page).fill(text);
    await panelButton(page, "Send").click();
    await expect(messageShown(page, text)).toBeVisible();
    await expect(answerField(page)).toHaveValue("");
  }
  await expect(messagesShown(page)).toHaveCount(3);
  await expect(messagesShown(page).last()).toContainText("Then we keep them.");

  await panelButton(page, "Back").click();
  await expect(discussionRow(page, "Do we need every table?")).toContainText("2 replies");
  const [threadId = ""] = await storedDiscussionIds(page.request);
  expect(await storedTexts(page.request, threadId)).toEqual([
    "Do we need **every** table?",
    "I think so.",
    "Then we keep them.",
  ]);

  await expect(status(page)).toHaveText(/^saved /);
  expect(wholeSaves).toEqual([]);
  expect((await storedDiagram(page)).revision).toBe(1);
});

for (const { failure, fail, reason } of [
  {
    failure: "without a network",
    fail: (route: Route) => route.abort(),
    reason: "The server could not be reached.",
  },
  {
    failure: "with an answer that got lost",
    fail: async (route: Route) => {
      expect((await route.fetch()).status()).toBe(201);
      await route.abort();
    },
    reason: "The server could not be reached.",
  },
  {
    failure: "with 500",
    fail: answerWithError(500, "internal", "Something went wrong on the server."),
    reason: "Something went wrong on the server.",
  },
  {
    failure: "with 429",
    fail: answerWithError(429, "too_many_requests", "Too many requests. Wait a moment."),
    reason: "Too many requests. Wait a moment.",
  },
]) {
  test(`DS-01.6 an answer that fails ${failure} stays with the reason, and Try again stores it once`, async ({
    page,
  }) => {
    await openOnlineShopFromServer(page);
    const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
    await openDiscussionsTab(page);
    await openDiscussion(page, "Why two totals?");
    const sentMessages = recordSentMessages(page);
    await failNextMessage(page, fail);

    await answerField(page).fill("One is a copy.");
    await panelButton(page, "Send").click();
    await expect(problem(page)).toContainText(reason);
    await expect(answerField(page)).toHaveValue("One is a copy.");
    await expect(status(page)).toHaveText(/^saved /);

    await panelButton(page, "Try again").click();
    await expect(messageShown(page, "One is a copy.")).toHaveCount(1);
    await expect(answerField(page)).toHaveValue("");
    await expect(problem(page)).toHaveCount(0);
    expect(sentMessages).toHaveLength(2);
    expect(sentMessages[1]).toEqual(sentMessages[0]);
    expect(await storedTexts(page.request, threadId)).toEqual([
      "Why two totals?",
      "One is a copy.",
    ]);
  });
}

test("DS-01.6 with a lost session the text stays, and goes out after signing in again", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await openDiscussionsTab(page);
  await panelButton(page, "New discussion").click();
  await newDiscussionField(page).fill("Why two totals?");
  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);
  await panelButton(page, "Send").click();
  await expect(problem(page)).toContainText("Try again");
  await expect(newDiscussionField(page)).toHaveValue("Why two totals?");

  await signInPage(page, admin);
  await panelButton(page, "Try again").click();
  await expect(messageShown(page, "Why two totals?")).toBeVisible();
  expect(await storedDiscussionIds(page.request)).toHaveLength(1);
});

test("DS-02.1 a discussion about a table that was just drawn waits until the server has the table", async ({
  page,
}) => {
  const connection = await followLiveConnection(page);
  await openOnlineShopFromServer(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  const sentMessages = recordSentMessages(page);
  connection.holdAnswers();
  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(page.getByTestId("status-bar")).toContainText("18 tables");
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+Shift+;");
  await expect(discussedObject(page)).toBeVisible();
  await expect(discussedObject(page)).not.toContainText("Whole diagram");
  await newDiscussionField(page).fill("What goes in here?");
  await panelButton(page, "Send").click();
  await expect(panelButton(page, "Sending")).toBeVisible();
  await expect.poll(() => connection.sentBatches.length).toBeGreaterThan(0);
  expect(sentMessages).toEqual([]);

  connection.releaseAnswers();
  await expect(messageShown(page, "What goes in here?")).toBeVisible();
  expect(sentMessages).toHaveLength(1);
  expect(sentMessages[0]).toMatchObject({ anchor: { kind: "table" } });
});

test("DS-01.6 a message is changed from exactly what was typed, and its earlier text is in no answer", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "The **secret** total");
  await openDiscussionsTab(page);
  await openDiscussion(page, "The secret total");
  await expect(messagesShown(page).first()).not.toContainText("edited");
  await chooseInMessageMenu(page, "The secret total", "Change");
  await expect(changeField(page)).toBeFocused();
  await expect(changeField(page)).toHaveValue("The **secret** total");
  await expect(panelButton(page, "Save")).toBeInViewport();

  await changeField(page).fill("  ");
  await expect(changeField(page)).toHaveAccessibleDescription("A message cannot be empty.");
  await expect(panelButton(page, "Save")).toBeDisabled();

  // A failed change keeps the new text too.
  await page.route("**/discussions/**", (route) =>
    route.request().method() === "PUT" ? route.abort() : route.fallback(),
  );
  await changeField(page).fill("The total");
  await panelButton(page, "Save").click();
  await expect(problem(page)).toContainText("The server could not be reached.");
  await expect(changeField(page)).toHaveValue("The total");
  await page.unroute("**/discussions/**");
  await panelButton(page, "Try again").click();
  await expect(changeField(page)).toHaveCount(0);
  await expect(messageShown(page, "The total")).toContainText("edited");

  const thread = await page.request.get(`${discussionsAddress}/${threadId}`);
  expect(await thread.text()).not.toContain("secret");
  const list = await page.request.get(discussionsAddress);
  expect(await list.text()).not.toContain("secret");
});

test("DS-06.5 deleting asks first, the first message keeps its place, and the last one takes the discussion along", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await answerThroughApi(page.request, threadId, "One is a copy.");
  await answerThroughApi(page.request, threadId, "Then drop it.");
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");

  await chooseInMessageMenu(page, "Then drop it.", "Delete");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await storedTexts(page.request, threadId)).toHaveLength(3);

  await chooseInMessageMenu(page, "Then drop it.", "Delete");
  await confirmDeleting(page, "message");
  await expect(messagesShown(page)).toHaveCount(2);

  await chooseInMessageMenu(page, "Why two totals?", "Delete");
  await confirmDeleting(page, "message");
  await expect(messagesShown(page).first()).toContainText("Message deleted");
  expect(await storedTexts(page.request, threadId)).toEqual([null, "One is a copy."]);

  await chooseInMessageMenu(page, "One is a copy.", "Delete");
  await confirmDeleting(page, "message");
  await expect(discussionsPanel(page)).toContainText("No open discussions.");
  await expect(discussionRows(page)).toHaveCount(0);
  expect((await page.request.get(`${discussionsAddress}/${threadId}`)).status()).toBe(404);
});

test("leaving the editor with text that was not sent asks first", async ({ page, server }) => {
  await openOnlineShopFromServer(page);
  await openDiscussionsTab(page);
  await panelButton(page, "New discussion").click();
  await newDiscussionField(page).fill("Why two totals?");
  // The panel need not show it.
  await page.keyboard.press("ControlOrMeta+;");
  await expect(discussionsPanel(page)).toHaveCount(0);

  const browserQuestion = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const browserDialog = await browserQuestion;
  expect(browserDialog.type()).toBe("beforeunload");
  await browserDialog.dismiss();

  const goBack = () => page.getByRole("link", { name: "Back to your diagrams" }).click();
  const question = page.getByRole("dialog", { name: "Leave without sending?" });
  await goBack();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Shift+;");
  await expect(newDiscussionField(page)).toHaveValue("Why two totals?");

  await goBack();
  await question.getByRole("button", { name: "Leave" }).click();
  await expect(page).toHaveURL(`${server.origin}/`);
  expect(await storedDiscussionIds(page.request)).toEqual([]);
});
