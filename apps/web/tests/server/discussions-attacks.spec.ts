// What people may paste into the Discussions tab, against the real binary: texts that try to run or
// load something (DS-10.2), and texts made to be wide (DS-10.5). That no text made to be slow makes the page
// wait is measured in tests/performance/discussion-texts-speed.spec.ts.
import type { Page } from "@playwright/test";

import { attackTexts } from "../../src/lib/features/discussions/message-text/attack-texts";
import { openOnlineShop } from "./diagram-steps";
import {
  answerThroughApi,
  discussionRows,
  discussionsPanel,
  messagesShown,
  openDiscussionsTab,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";
import { foreignPartsIn, nameAuthors, storeShopWithTables } from "./thread-attack-steps";

const rowOf = (page: Page, threadId: string) =>
  discussionsPanel(page).locator(`[data-discussion-row="${threadId}"]`);

async function openThread(page: Page, threadId: string): Promise<void> {
  await rowOf(page, threadId).getByRole("button").click();
  await expect(messagesShown(page).first()).toBeVisible();
}

test.describe("attacks", () => {
  // High enough that every row of the list is drawn.
  test.use({ viewport: { width: 1600, height: 6000 } });

  test("DS-10.2 no attack text runs or loads anything as message, author name or table name", async ({
    page,
    server,
  }) => {
    test.setTimeout(120_000);
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    const foreignRequests: string[] = [];
    page.on("request", (request) => {
      const { origin, protocol } = new URL(request.url());
      if (protocol.startsWith("http") && origin !== server.origin) {
        foreignRequests.push(request.url());
      }
    });

    const tableIds = await storeShopWithTables(page, attackTexts);
    const threadIds: string[] = [];
    for (const [position, text] of attackTexts.entries()) {
      const anchor = { kind: "table", id: tableIds[position]! } as const;
      threadIds.push(await startDiscussionThroughApi(page.request, text, anchor));
    }
    // One discussion has all of them, on the table with an image for a name.
    const imagePosition = attackTexts.indexOf("<img src=x onerror=alert(1)>");
    const longThreadId = threadIds[imagePosition]!;
    for (const text of attackTexts) {
      await answerThroughApi(page.request, longThreadId, text);
    }
    await nameAuthors(page, attackTexts);
    await openOnlineShop(page);
    await openDiscussionsTab(page);

    await expect(discussionRows(page)).toHaveCount(attackTexts.length);
    const rows = await discussionRows(page).evaluateAll((elements) =>
      elements.map((row) => ({
        threadId: row.getAttribute("data-discussion-row"),
        tableName: row.querySelector("[data-discussed-object] [title]")?.textContent,
        authorName: row.querySelector("bdi")?.textContent,
      })),
    );
    expect(rows.map(({ authorName }) => authorName)).toEqual(attackTexts);
    const namesByThread = new Map(rows.map(({ threadId, tableName }) => [threadId, tableName]));
    expect(threadIds.map((threadId) => namesByThread.get(threadId))).toEqual(attackTexts);
    expect(await foreignPartsIn(discussionsPanel(page))).toEqual([]);

    await openThread(page, longThreadId);
    await expect(messagesShown(page)).toHaveCount(attackTexts.length + 1);
    const authorNames = await messagesShown(page)
      .locator("[data-message-author]")
      .evaluateAll((elements) => elements.map((element) => element.textContent));
    expect(authorNames).toEqual([...attackTexts, attackTexts[0]]);
    await expect(discussionsPanel(page).locator("h2 [title]")).toHaveText(
      attackTexts[imagePosition]!,
    );
    expect(await foreignPartsIn(discussionsPanel(page))).toEqual([]);

    // What was to run or load would have by now.
    await page.waitForLoadState("networkidle");
    expect(dialogs).toEqual([]);
    expect(foreignRequests).toEqual([]);
  });
});

test.describe("wide texts", () => {
  test.use({ viewport: { width: 1600, height: 1000 } });

  test("DS-10.5 a long word wraps and a wide code block scrolls, at the panel's smallest width", async ({
    page,
  }) => {
    const longName = "a_very_long_table_name_".repeat(5);
    const [tableId = ""] = await storeShopWithTables(page, [longName]);
    const threadId = await startDiscussionThroughApi(page.request, "W".repeat(2_000), {
      kind: "table",
      id: tableId,
    });
    for (const text of [
      `https://shop.example/${"path".repeat(200)}`,
      `\`${"inline_code_".repeat(50)}\` and **${"b".repeat(500)}**`,
      `> - ${"nested".repeat(100)}`,
      `\`\`\`\nSELECT ${"wide_column, ".repeat(50)}\n\`\`\``,
    ]) {
      await answerThroughApi(page.request, threadId, text);
    }
    await nameAuthors(page, ["N".repeat(100)]);
    await openOnlineShop(page);
    await openDiscussionsTab(page);
    await page.setViewportSize({ width: 320, height: 900 });
    await expect(discussionRows(page)).toHaveCount(1);

    /** What reaches over the panel's edges, but for the inside of a code block. */
    const partsOutside = () =>
      discussionsPanel(page).evaluate((panel) => {
        const panelBox = panel.getBoundingClientRect();
        return [...panel.querySelectorAll("*")]
          .filter((element) => !element.closest(".sr-only") && !element.closest("pre > *"))
          .filter((element) => {
            const box = element.getBoundingClientRect();
            return box.right > panelBox.right + 1 || box.left < panelBox.left - 1;
          })
          .map((element) => `${element.tagName} ${element.className}`);
      });
    expect(await partsOutside(), "the list").toEqual([]);
    await openThread(page, threadId);
    await expect(messagesShown(page)).toHaveCount(5);
    expect(await partsOutside(), "the discussion").toEqual([]);

    const scrolledTo = await discussionsPanel(page)
      .locator("pre")
      .evaluate((codeBlock) => {
        codeBlock.scrollLeft = 100;
        return codeBlock.scrollLeft;
      });
    expect(scrolledTo).toBe(100);
    const isMessageListScrollingSideways = await discussionsPanel(page)
      .getByRole("group", { name: "Messages" })
      .evaluate((list) => list.scrollWidth > list.clientWidth);
    expect(isMessageListScrollingSideways).toBe(false);
  });
});
