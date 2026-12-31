// Steps with texts that try to run or load something (DS-10.2), for the Discussions tab and the bubble
// beside a pin.
import { expect, type Locator, type Page } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import { onlineShopId, onlineShopText } from "./diagram-steps";

/** Stores the online shop with one more table for each name, and answers the tables' ids. */
export async function storeShopWithTables(page: Page, tableNames: string[]): Promise<string[]> {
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
export async function nameAuthors(page: Page, authorNames: string[]): Promise<void> {
  await page.route(`**/api/diagrams/${onlineShopId}/discussions**`, async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    const body = (await response.json()) as {
      messages?: WrittenMessage[];
      threads?: { newest_message: WrittenMessage }[];
      canvas_threads?: { started_by: { name: string } }[];
    };
    const written = body.messages ?? body.threads?.map((thread) => thread.newest_message);
    for (const [position, message] of (written ?? []).entries()) {
      message.author.name = authorNames[position % authorNames.length] ?? "";
    }
    for (const [position, thread] of (body.canvas_threads ?? []).entries()) {
      thread.started_by.name = authorNames[position % authorNames.length] ?? "";
    }
    await route.fulfill({ response, json: body });
  });
}

/** What a text could have made in the panel, or the bubble, that the app did not draw. */
export function foreignPartsIn(shownThreads: Locator): Promise<string[]> {
  return shownThreads.evaluate((panel) => {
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
