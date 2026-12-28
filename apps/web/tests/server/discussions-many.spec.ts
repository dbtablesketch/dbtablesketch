// The list of discussions with 500 of them on the server build (DS-02.3, DS-02.6): few rows in the
// page, no long task while it is scrolled, and Back at the same place.
import type { Page } from "@playwright/test";

import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import {
  discussionRow,
  discussionRows,
  discussionsPanel,
  messageShown,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const discussionCount = 500;
const longestTaskMilliseconds = 50;

/** Every third one takes two lines, so the rows are not of one height. */
const beginningOf = (number: number) =>
  `Question ${String(number).padStart(3, "0")}${
    number % 3 === 0 ? " about a table with a long story that takes a second line in the list" : ""
  }`;

const listOf = (page: Page) => discussionsPanel(page).locator("#discussions-list");
const scrollPlace = (page: Page) => listOf(page).evaluate((list) => list.scrollTop);

type PageWithLongTasks = { longTasks: number[] };

/** Notes how long each long task of the page took, from its start on. */
async function recordLongTasks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const report = window as unknown as PageWithLongTasks;
    report.longTasks = [];
    new PerformanceObserver((entries) => {
      report.longTasks.push(...entries.getEntries().map(({ duration }) => Math.round(duration)));
    }).observe({ type: "longtask" });
  });
}

test("DS-02.6 DS-02.3 a list of 500 keeps fewer than 60 rows in the page and scrolls without a long task, and Back returns to its place", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await storeOnlineShop(page);
  for (let number = 1; number <= discussionCount; number += 1) {
    await startDiscussionThroughApi(page.request, beginningOf(number));
  }
  await recordLongTasks(page);
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await expect(discussionRow(page, beginningOf(discussionCount))).toBeVisible();
  await page.waitForLoadState("networkidle");
  // Tasks are told a moment after they end; those of opening the editor are not what is measured.
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    (window as unknown as PageWithLongTasks).longTasks = [];
  });

  await listOf(page).hover();
  const oldest = discussionRow(page, "Question 001");
  let mostRows = 0;
  for (let step = 0; step < 300 && (await oldest.count()) === 0; step += 1) {
    await page.mouse.wheel(0, 500);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    mostRows = Math.max(mostRows, await discussionRows(page).count());
  }
  await listOf(page).evaluate((list) => (list.scrollTop = list.scrollHeight));
  await expect(oldest).toBeInViewport();
  await expect(oldest).toHaveAttribute("aria-posinset", String(discussionCount));
  await expect(oldest).toHaveAttribute("aria-setsize", String(discussionCount));
  expect(mostRows).toBeGreaterThan(0);
  expect(mostRows).toBeLessThan(60);

  await page.waitForTimeout(300);
  const longTasks = await page.evaluate(() => (window as unknown as PageWithLongTasks).longTasks);
  const summary = `Scrolling ${discussionCount} discussions, tasks over 50 ms: ${longTasks.join(", ") || "none"}; at most ${mostRows} rows`;
  console.log(summary);
  await testInfo.attach("discussions-scroll", { body: summary, contentType: "text/plain" });
  expect(Math.max(0, ...longTasks), summary).toBeLessThanOrEqual(longestTaskMilliseconds);

  // Somewhere in the middle, from below, where the rows were measured on the way.
  await page.mouse.wheel(0, -12_000);
  await expect(oldest).toHaveCount(0);
  await expect.poll(() => scrollPlace(page)).toBeGreaterThan(5_000);
  const listBox = (await listOf(page).boundingBox())!;
  const middle = { x: listBox.x + listBox.width / 2, y: listBox.y + listBox.height / 2 };
  const threadId = await page.evaluate(
    ({ x, y }) =>
      document
        .elementsFromPoint(x, y)
        .map((element) => element.closest<HTMLElement>("[data-discussion-row]"))
        .find((row) => row !== null)?.dataset.discussionRow,
    middle,
  );
  const row = discussionsPanel(page).locator(`[data-discussion-row="${threadId}"]`);
  const question = /Question \d{3}/.exec((await row.textContent()) ?? "")?.[0] ?? "";
  const rowTop = (await row.boundingBox())!.y;
  const placeBefore = await scrollPlace(page);
  await row.getByRole("button").click();
  await expect(messageShown(page, question)).toBeVisible();
  await panelButton(page, "Back").click();
  await expect(row.getByRole("button")).toBeFocused();
  expect(Math.abs((await scrollPlace(page)) - placeBefore)).toBeLessThanOrEqual(1);
  expect(Math.abs((await row.boundingBox())!.y - rowTop)).toBeLessThanOrEqual(1);
  expect(await discussionRows(page).count()).toBeLessThan(60);

  // The keyboard goes on from there, row by row.
  const position = Number(await row.getAttribute("aria-posinset"));
  await page.keyboard.press("Tab");
  await expect(
    discussionsPanel(page)
      .locator(`[aria-posinset="${position + 1}"]`)
      .getByRole("button"),
  ).toBeFocused();
});
