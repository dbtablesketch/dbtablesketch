// Long answers of the assistant (AI-03.4, AI-03.5) and what is left of a day (AI-11.6), against the real
// binary and a provider inside the test: a schema of 200 tables in parts, an answer that is cut off twice,
// a text of 128,000 tokens, and a kept chat of 200 long messages, none of which may make the page wait.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { Page, TestInfo } from "@playwright/test";

import type { ChatMessage } from "../../src/lib/features/assistant/assistant-chat";
import { applyChanges, changeReview, expectReview } from "../e2e/change-review-pages";
import {
  announcement,
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  chatMessages,
  expectKeptChat,
  lastAnswer,
  messageArea,
  openAgreedAssistant,
  replaceKeptChat,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
} from "./assistant-steps";
import { openOnlineShopFromServer, storedDocument } from "./diagram-steps";
import { rightPanel } from "./discussion-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { describeLongFrames, recordLongTasks, takeLongTasks } from "./long-task-steps";
import { expect, test } from "./server-fixture";

// Without a trace: its snapshots of a page with a long chat take hundreds of milliseconds of the page.
test.use({ viewport: { width: 1600, height: 1000 }, trace: "off" });

const longestTaskMilliseconds = 50;
const tablesOfTheShop = 17;

/** What the model does, a turn for each request; the test fills it before it asks. */
let turns: (ModelTurn | Promise<ModelTurn>)[] = [];
let provider: FakeAssistantProvider;

test.beforeEach(async ({ page }) => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShopFromServer(page);
  await setAssistant(page.request, provider);
});
test.afterEach(() => provider.close());

/** Tables with ten columns each, as a model writes them. */
function addTables(firstNumber: number, count: number): Operation[] {
  return Array.from({ length: count }, (_, index): Operation => {
    const name = `ward_${firstNumber + index}`;
    return {
      op: "table.add",
      table: {
        id: `new_${name}`,
        name,
        columns: Array.from({ length: 10 }, (_, position) => ({
          id: `new_${name}_${position}`,
          name: position === 0 ? "id" : `value_${position}`,
          type: { name: "bigint", params: [], array_dims: 0 },
          primary_key: position === 0,
        })),
      },
    };
  });
}

const counts = (page: Page) => lastAnswer(page).locator("[data-suggestion-counts]");
const storedTableCount = async (page: Page) =>
  (await storedDocument(page)).document.schema.tables.length;

/** Opens the diagram anew with the panel, and forgets the long tasks of that. */
async function openToMeasure(page: Page): Promise<void> {
  await recordLongTasks(page);
  await page.reload();
  await openAgreedAssistant(page);
  await page.waitForLoadState("networkidle");
  await takeLongTasks(page);
}

/** Says in CI's log how long the page was busy since the last time, and that it was not too long. */
async function expectNoLongTask(page: Page, testInfo: TestInfo, what: string): Promise<void> {
  const longTasks = await takeLongTasks(page);
  const longFrames = await describeLongFrames(page);
  const summary = [
    `${what}, tasks over 50 ms: ${longTasks.join(", ") || "none"}`,
    ...longFrames.slice(0, 8),
  ].join("\n  ");
  console.log(summary);
  await testInfo.attach("long-tasks", { body: summary, contentType: "text/plain" });
  expect.soft(Math.max(0, ...longTasks), summary).toBeLessThanOrEqual(longestTaskMilliseconds);
}

test("AI-03.4 200 tables in ten parts are counted while they come, and are one suggestion and one undo step", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await openToMeasure(page);
  let release = () => {};
  const whenReleased = new Promise<void>((resolve) => (release = resolve));
  const parts = Array.from({ length: 10 }, (_, part) => suggest(addTables(part * 20, 20)));
  turns = [
    ...parts.slice(0, 2),
    whenReleased.then(() => parts[2]!),
    ...parts.slice(3),
    { text: "That is the hospital." },
  ];
  try {
    await askAssistant(page, "Make a schema for a whole hospital.");
    await expect(lastAnswer(page)).toContainText("40 tables so far");
    await expect(viewChanges(page)).toHaveCount(0);
  } finally {
    release();
  }
  await expect(counts(page)).toHaveText(/^200 tables added/, { timeout: 30_000 });
  await expect(lastAnswer(page)).toContainText("That is the hospital.");
  await expect(lastAnswer(page)).not.toContainText("so far");
  await expect(assistantButton(page, "View changes")).toHaveCount(1);
  expect(provider.requests).toHaveLength(11);
  await expectNoLongTask(page, testInfo, "200 tables in ten parts");

  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect.poll(() => storedTableCount(page)).toBe(tablesOfTheShop + 200);
  await assistantButton(page, "Undo all").click();
  await expect(lastAnswer(page)).toContainText("Undone:");
  await expect.poll(() => storedTableCount(page)).toBe(tablesOfTheShop);
});

test("AI-03.5 an answer that is cut off twice goes on twice, and at the end one suggestion has all of it", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await openToMeasure(page);
  const goOn = assistantButton(page, "Continue");
  turns = [{ ...suggest(addTables(0, 300)), isCutOff: true }];
  await askAssistant(page, "Make a schema for a whole hospital.");
  await expect(lastAnswer(page)).toContainText("The answer was cut off.");
  await expect(counts(page)).toHaveText(/^300 tables added/, { timeout: 30_000 });
  await expect(announcement(page)).toHaveText("The answer was cut off.");
  await takeLongTasks(page);

  turns = [{ ...suggest(addTables(300, 50)), isCutOff: true }];
  await goOn.click();
  await expect(counts(page)).toHaveText(/^350 tables added/, { timeout: 30_000 });
  await expect(lastAnswer(page)).toContainText("The answer was cut off.");
  await expect(assistantButton(page, "View changes")).toHaveCount(1);
  // The model is told what it has made already.
  expect(provider.requests.at(-1)!.bodyText).toContain("ward_299");

  turns = [suggest(addTables(350, 1)), { text: "That is the hospital." }];
  await goOn.click();
  await expect(counts(page)).toHaveText(/^351 tables added/, { timeout: 30_000 });
  await expect(goOn).toHaveCount(0);
  await expect(assistantButton(page, "View changes")).toHaveCount(1);
  await expect(lastAnswer(page)).not.toContainText("left out");
  await expectNoLongTask(page, testInfo, "Two Continues after 300 tables");
});

/**
 * Paragraphs with names of tables, lists and code: about 128,000 tokens of four characters, or this many
 * characters.
 */
function longText(characterCount = 512_000): string {
  const blocks: string[] = [];
  let length = 0;
  for (let number = 0; length < characterCount; number += 1) {
    const block = [
      `Part ${number} is about \`orders\`, **which** has one row for each order, and \`ward_${number}\`.`,
      `- \`users\` has the person\n- \`ward_${number}\` has where they are\n- the rest is in \`payments\``,
      `\`\`\`sql\nSELECT orders.id FROM orders WHERE orders.id = ${number};\n\`\`\``,
    ][number % 3]!;
    blocks.push(block);
    length += block.length + 2;
  }
  return [...blocks, "This is the end of it."].join("\n\n");
}

test("AI-03.4 a text of 128,000 tokens is drawn without a long task, and follows its end only for who is there", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await openToMeasure(page);
  turns = [{ pieces: longText().match(/[^]{1,16}/g)! }];
  await askAssistant(page, "Explain every table.");
  const place = () =>
    messageArea(page).evaluate(({ scrollTop, scrollHeight, clientHeight }) => ({
      scrollTop,
      scrollHeight,
      pixelsToEnd: scrollHeight - scrollTop - clientHeight,
    }));
  await expect.poll(async () => (await place()).scrollTop).toBeGreaterThan(2_000);
  expect((await place()).pixelsToEnd).toBeLessThanOrEqual(1);

  // A little up is enough to read on there.
  await messageArea(page).hover();
  await page.mouse.wheel(0, -10);
  await expect.poll(async () => (await place()).pixelsToEnd).toBeGreaterThan(200);
  const reading = await place();
  await expect
    .poll(async () => (await place()).scrollHeight)
    .toBeGreaterThan(reading.scrollHeight + 1_000);
  expect((await place()).scrollTop).toBe(reading.scrollTop);

  await messageArea(page).evaluate((area) => (area.scrollTop = area.scrollHeight));
  const followed = await place();
  await expect
    .poll(async () => (await place()).scrollHeight)
    .toBeGreaterThan(followed.scrollHeight + 1_000);
  await expect.poll(async () => (await place()).pixelsToEnd).toBeLessThanOrEqual(1);

  // Not by the text, since reading all of it would be a long task of the test's own.
  await expect(announcement(page)).toHaveText("The answer is finished.", { timeout: 90_000 });
  await expectNoLongTask(page, testInfo, "A text of 128,000 tokens");
  await expect(assistantPanel(page).getByText("This is the end of it.")).toBeInViewport();
});

test("AI-09.1 a kept chat of 200 messages with long texts opens without a long task, and who reads keeps their place", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await openToMeasure(page);
  await askAssistant(page, "How many tables are there?");
  await expect(lastAnswer(page)).toContainText("Nothing more.");
  await expectKeptChat(page, "Nothing more.");
  const text = longText(8_000);
  await replaceKeptChat(
    page,
    Array.from({ length: 100 }, (_, number): ChatMessage[] => [
      { id: `question-${number}`, author: "person", text: `Question ${number}` },
      {
        id: `answer-${number}`,
        author: "assistant",
        text,
        status: "finished",
        addedTableCount: 0,
        suggestion: null,
        leftOutReasons: [],
      },
    ]).flat(),
  );
  const issuesTab = rightPanel(page).getByRole("tab", { name: /^Issues/ });
  await issuesTab.click();
  await page.reload();
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await issuesTab.click();
  await expect(assistantPanel(page)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await takeLongTasks(page);

  await assistantTab(page).click();
  await expect(messageArea(page)).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });
  await expectNoLongTask(page, testInfo, "A kept chat of 200 messages, first opened");
  await expect(chatMessages(page)).toHaveCount(200);
  await expect(lastAnswer(page).getByText("This is the end of it.")).toBeInViewport();

  await issuesTab.click();
  await expect(assistantPanel(page)).toHaveCount(0);
  await takeLongTasks(page);
  await assistantTab(page).click();
  await messageArea(page).hover();
  await page.mouse.wheel(0, -300);
  await expect
    .poll(() =>
      messageArea(page).evaluate(
        ({ scrollHeight, scrollTop, clientHeight }) => scrollHeight - scrollTop - clientHeight,
      ),
    )
    .toBeGreaterThan(200);
  // The beginning of an answer can still be on its way, its end is there from the first frame on.
  const endOfLastAnswer = () =>
    lastAnswer(page).evaluate((answer) => answer.getBoundingClientRect().bottom);
  const readAt = await endOfLastAnswer();
  await expect(messageArea(page)).toHaveAttribute("aria-busy", "true");
  await expect(messageArea(page)).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });
  expect(Math.abs((await endOfLastAnswer()) - readAt)).toBeLessThanOrEqual(2);
  await expectNoLongTask(page, testInfo, "A kept chat of 200 messages, opened again");
  await expect(chatMessages(page)).toHaveCount(200);
});

test("AI-11.6 what is left today shows before the first question, and at the end when one can ask again", async ({
  page,
}) => {
  await setAssistant(page.request, { messages_per_day: 2 });
  await page.reload();
  await openAgreedAssistant(page);
  await expect(assistantPanel(page)).toContainText("2 messages left today");
  await askAssistant(page, "How many tables are there?");
  await expect(assistantPanel(page)).toContainText("1 message left today");
  await askAssistant(page, "And columns?");
  const limit = assistantPanel(page).locator("[data-assistant-limit]");
  await expect(limit).toHaveText(/^You have no messages left today\. You can ask again at .+\.$/);

  await page.reload();
  await expect(assistantTab(page)).toBeVisible();
  await expect(limit).toHaveText(/^You have no messages left today\. You can ask again at .+\.$/);
  await assistantField(page).fill("One more");
  await expect(assistantButton(page, "Send")).toBeDisabled();
  expect(provider.requests).toHaveLength(2);
});
