// What people may paste into the Discussions tab, against the real binary: texts that try to run or
// load something (DS-10.2), and texts made to be wide (DS-10.5). That no text made to be slow makes the page
// wait is measured in tests/performance/discussion-texts-speed.spec.ts.
import type { Page } from "@playwright/test";

import { attackTexts } from "../../src/lib/features/discussions/message-text/attack-texts";
import { setUpThroughApi } from "./account-steps";
import { onlineShopId, onlineShopText, openOnlineShop } from "./diagram-steps";
import {
  answerThroughApi,
  discussionRows,
  discussionsPanel,
  messagesShown,
  openDiscussionsTab,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";

const rowOf = (page: Page, threadId: string) =>
  discussionsPanel(page).locator(`[data-discussion-row="${threadId}"]`);

async function openThread(page: Page, threadId: string): Promise<void> {
  await rowOf(page, threadId).getByRole("button").click();
  await expect(messagesShown(page).first()).toBeVisible();
}

/** Stores the online shop with one more table for each name, and answers the tables' ids. */
async function storeShopWithTables(page: Page, tableNames: string[]): Promise<string[]> {
  await setUpThroughApi(page.request);
  const shop = JSON.parse(onlineShopText);
  const users = shop.schema.tables.find((table: { id: string }) => table.id === "users");
  const tableIds = tableNames.map((_, position) => `named_table_${position}`);
  for (const [position, tableName] of tableNames.entries()) {
    const tableId = tableIds[position]!;
    shop.schema.tables.push({
      ...users,
      id: tableId,
      name: tableName,
      group_id: null,
      columns: [{ ...users.columns[0], id: `${tableId}_id` }],
      indexes: [],
      checks: [],
    });
    shop.layout.tables[tableId] = {
      ...shop.layout.tables.users,
      x: 3000 + (position % 8) * 400,
      y: Math.floor(position / 8) * 200,
    };
  }
  const created = await page.request.post("/api/diagrams", {
    data: JSON.stringify(shop),
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  return tableIds;
}

type WrittenMessage = { author: { name: string } };

/** Gives each author in the answers another name of the list, in the order they come. */
async function nameAuthors(page: Page, authorNames: string[]): Promise<void> {
  await page.route(`**/api/diagrams/${onlineShopId}/discussions**`, async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    const body = (await response.json()) as {
      messages?: WrittenMessage[];
      threads?: { newest_message: WrittenMessage }[];
    };
    const written = body.messages ?? body.threads?.map((thread) => thread.newest_message);
    for (const [position, message] of (written ?? []).entries()) {
      message.author.name = authorNames[position % authorNames.length] ?? "";
    }
    await route.fulfill({ response, json: body });
  });
}

/** What a text could have made in the panel that the app did not draw. */
function readForeignParts(page: Page): Promise<string[]> {
  return discussionsPanel(page).evaluate((panel) => {
    const inMessages = "A BLOCKQUOTE BR CODE DIV EM LI OL P PRE STRONG UL".split(" ");
    const inPanel = [...inMessages, ..."BDI BUTTON FORM H2 LABEL SPAN TEXTAREA TIME".split(" ")];
    const found: string[] = [];
    for (const element of panel.querySelectorAll("*")) {
      // The app's own icons.
      if (element.closest("svg.lucide-icon")) {
        continue;
      }
      const message = element.closest("[data-discussion-message]");
      const isInText = message?.lastElementChild?.contains(element) ?? false;
      if (!(isInText ? inMessages : inPanel).includes(element.tagName)) {
        found.push(`<${element.tagName}>`);
      }
      for (const { name, value } of element.attributes) {
        if (/^on/i.test(name) || ["src", "srcdoc", "action", "formaction"].includes(name)) {
          found.push(`${element.tagName} ${name}="${value}"`);
        }
      }
      if (element instanceof HTMLAnchorElement) {
        const isSafe = ["http:", "https:", "mailto:"].includes(element.protocol);
        if (!isSafe || element.rel !== "noopener noreferrer nofollow") {
          found.push(`link to ${element.getAttribute("href")}`);
        }
      }
    }
    return found;
  });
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
    expect(await readForeignParts(page)).toEqual([]);

    await openThread(page, longThreadId);
    await expect(messagesShown(page)).toHaveCount(attackTexts.length + 1);
    const authorNames = await messagesShown(page)
      .locator("[data-message-author]")
      .evaluateAll((elements) => elements.map((element) => element.textContent));
    expect(authorNames).toEqual([...attackTexts, attackTexts[0]]);
    await expect(discussionsPanel(page).locator("h2 [title]")).toHaveText(
      attackTexts[imagePosition]!,
    );
    expect(await readForeignParts(page)).toEqual([]);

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
