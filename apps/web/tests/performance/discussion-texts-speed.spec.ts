// A message made to be slow costs nobody their editor (DS-10.5), on the server build against the real
// binary, as in live-speed.spec.ts: it opens in the Discussions tab without a long main-thread task. Each
// may be measured once more when it misses. What the tests check of other hostile texts is in
// tests/server/discussions-attacks.spec.ts.
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { openOnlineShop, storeOnlineShop } from "../server/diagram-steps";
import {
  discussionRows,
  discussionsPanel,
  messagesShown,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
} from "../server/discussion-steps";
import { describeLongFrames, recordLongTasks, takeLongTasks } from "../server/long-task-steps";
import { expect, test } from "../server/server-fixture";

const { discussionTexts: budget } = JSON.parse(
  readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
) as { discussionTexts: { longestTaskMilliseconds: number; attempts: number } };

const longestMessage = 10_000;

const repeated = (characters: string) =>
  characters.repeat(longestMessage / characters.length + 1).slice(0, longestMessage);

/** Slow to read, or as much to draw as the look before the parser lets through. */
const slowTexts: [kind: string, text: string][] = [
  ["[", repeated("[")],
  ["*", repeated("*")],
  [">", repeated(">")],
  ["*_", repeated("*_")],
  ["quotes", repeated("> ")],
  ["lines", repeated("a\n")],
  ["a list", "- a\n".repeat(250)],
  ["nested lists", Array.from({ length: 36 }, (_, level) => `${"  ".repeat(level)}- a\n`).join("")],
  ["bold words", `${"**a** ".repeat(140)}${"a".repeat(9_000)}`],
  ["links", "[a](https://shop.example/a) ".repeat(100)],
];

async function openThread(page: Page, threadId: string): Promise<void> {
  const row = discussionsPanel(page).locator(`[data-discussion-row="${threadId}"]`);
  await row.getByRole("button").click();
  await expect(messagesShown(page).first()).toBeVisible();
}

test(`DS-10.5 no message made to be slow shows with a main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await storeOnlineShop(page);
  const threadIds: string[] = [];
  for (const [, text] of slowTexts) {
    threadIds.push(await startDiscussionThroughApi(page.request, text));
  }
  await recordLongTasks(page);
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  // At the panel's smallest width, where a text takes the most lines.
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(discussionRows(page).first()).toBeVisible();
  await page.waitForLoadState("networkidle");

  const longestTasks: Record<string, number> = {};
  const lines: string[] = [];
  for (const [position, [kind]] of slowTexts.entries()) {
    let longest = Infinity;
    for (
      let attempt = 1;
      attempt <= budget.attempts && longest > budget.longestTaskMilliseconds;
      attempt += 1
    ) {
      await takeLongTasks(page);
      await openThread(page, threadIds[position]!);
      const longTasks = await takeLongTasks(page);
      longest = Math.max(0, ...longTasks);
      if (longTasks.length > 0) {
        const longFrames = await describeLongFrames(page);
        lines.push(
          `${kind}, attempt ${attempt}, tasks over 50 ms: ${longTasks.join(", ")}`,
          ...longFrames.slice(0, 3).map((line) => `  ${line}`),
        );
      }
      await panelButton(page, "Back").click();
      await expect(discussionRows(page).first()).toBeVisible();
    }
    longestTasks[kind] = longest;
  }
  const summary = [
    `Longest task of each slow message: ${JSON.stringify(longestTasks)}`,
    ...lines,
  ].join("\n");
  console.log(summary);
  await testInfo.attach("slow-messages", { body: summary, contentType: "text/plain" });
  expect(Math.max(...Object.values(longestTasks)), summary).toBeLessThanOrEqual(
    budget.longestTaskMilliseconds,
  );
});
