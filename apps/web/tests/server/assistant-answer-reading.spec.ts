// What people do with an answer of many sections (AI-03.4): find a word in it, select and copy it, press
// its buttons, and have it read out. Against the real binary and a provider inside the test.
import type { Page } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import { readClipboardText } from "../e2e/clipboard-steps";
import {
  announcement,
  askAssistant,
  assistantButton,
  lastAnswer,
  messageArea,
  openAgreedAssistant,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShopFromServer } from "./diagram-steps";
import { startFakeAssistantProvider, type FakeAssistantProvider } from "./fake-assistant-provider";
import { endOfLongText, longText, waitForEndOfLongText } from "./long-answer-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Several sections, most of them out of view. */
const answerText = longText(16_000);
let provider: FakeAssistantProvider;

test.beforeEach(async ({ page }) => {
  provider = await startFakeAssistantProvider("openai_compatible", () => ({
    pieces: answerText.match(/[^]{1,16}/g)!,
  }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShopFromServer(page);
  await setAssistant(page.request, provider);
  await page.reload();
  await openAgreedAssistant(page);
  await askAssistant(page, "Explain every table.");
  await expect(announcement(page)).toHaveText("The answer is finished.");
  await waitForEndOfLongText(page);
});
test.afterEach(() => provider.close());

const chatText = (page: Page) => lastAnswer(page).locator("[data-chat-text]");
const readClipboard = (page: Page) => readClipboardText(page);

// A script's search only selects what it finds; that the search bar scrolls to it is the browser's own.
test("AI-03.4 a search finds a word far up in a long answer, and the chat stays where it is", async ({
  page,
}) => {
  const scrollTop = () => messageArea(page).evaluate((area) => area.scrollTop);
  const end = await scrollTop();
  const found = await page.evaluate(() => {
    // The browser has this as `find`, which the types leave out.
    const { find } = window as unknown as { find: (...options: unknown[]) => boolean };
    const isFound = find.call(window, "Part 3 is about", false, true);
    const paragraph = getSelection()?.anchorNode?.parentElement?.closest("p");
    paragraph?.scrollIntoView({ block: "center" });
    return { isFound, selected: String(getSelection()), paragraph: paragraph?.textContent };
  });
  expect(found).toEqual({
    isFound: true,
    selected: "Part 3 is about",
    paragraph: "Part 3 is about orders, which has one row for each order, and ward_3.",
  });
  await expect(chatText(page).getByText("Part 3 is about")).toBeInViewport();
  // The sections that come into view get their real height, and the end is not followed for that.
  await page.waitForTimeout(500);
  expect(await scrollTop()).toBeLessThan(end - 1_000);
  await expect(chatText(page).getByText("Part 3 is about")).toBeInViewport();
});

test("AI-03.4 all of a long answer is copied, from its first word to its last", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await chatText(page).evaluate((text) => getSelection()!.selectAllChildren(text));
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(() => readClipboard(page)).toContain(endOfLongText);
  const copied = await readClipboard(page);
  // Each block once and in its order, also those that were never in view.
  const numbers = [...copied.matchAll(/Part (\d+) is about|orders\.id = (\d+);/g)].map((match) =>
    Number(match[1] ?? match[2]),
  );
  const written = [...answerText.matchAll(/Part (\d+) is about|orders\.id = (\d+);/g)].map(
    (match) => Number(match[1] ?? match[2]),
  );
  expect(numbers).toEqual(written);
});

test("AI-01.8 the buttons in a long answer copy their own block of code, by pointer and by keyboard", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const codeOf = (number: number) => `SELECT orders.id FROM orders WHERE orders.id = ${number};`;
  await assistantButton(page, "Copy").first().click();
  await expect.poll(() => readClipboard(page)).toBe(codeOf(2));
  await assistantButton(page, "Copy").nth(1).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => readClipboard(page)).toBe(codeOf(5));
});

test("AI-06.6 the name of a table far up in a long answer locates it", async ({ page }) => {
  await assistantButton(page, "payments").first().click();
  await expect(
    page.locator(".svelte-flow__node.selected", { has: card(page, "payments") }),
  ).toBeInViewport();
});

test("AI-03.4 a screen reader gets the paragraphs, lists, code and buttons of a long answer", async ({
  page,
}) => {
  const text = chatText(page);
  await messageArea(page).evaluate((area) => (area.scrollTop = 0));
  const count = (pattern: RegExp) => [...answerText.matchAll(pattern)].length;
  await expect(text.getByRole("listitem")).toHaveCount(count(/^- /gm));
  await expect(text.getByRole("group", { name: "Code", exact: true })).toHaveCount(
    count(/^```sql$/gm),
  );
  await expect(text.getByRole("button", { name: "Copy", exact: true })).toHaveCount(
    count(/^```sql$/gm),
  );
  const firstList = text.getByRole("list").first();
  await expect(firstList).toMatchAriaSnapshot(`
    - list:
      - listitem:
        - paragraph:
          - button "users"
          - text: has the person
      - listitem:
        - paragraph:
          - code: ward_1
          - text: has where they are
      - listitem:
        - paragraph:
          - text: the rest is in
          - button "payments"
  `);
});
