// A patch imported into an empty diagram that somebody else has open too (AL-01.4, RT-07.1), against
// the real binary: everybody gets all of it, and one undo takes it back for everybody.
import type { Page } from "@playwright/test";

import { expectTablesInStatusBar, undoLastChange } from "../e2e/import-dialog-pages";
import { choosePrompt, exampleAnswer, importCodeBlock } from "../e2e/tools-ai-prompts-pages";
import { setUpThroughApi } from "./account-steps";
import { storeDiagram } from "./dashboard-pages";
import { pageInAnotherBrowser } from "./diagram-steps";
import { expect, test } from "./server-fixture";

const viewport = { width: 1600, height: 1000 };
test.use({ viewport });

type StoredSchema = Record<"tables" | "relationships" | "notes" | "groups" | "enums", unknown[]>;

/** How many of each object the server has. */
async function storedCounts(page: Page, diagramId: string) {
  const answer = await page.request.get(`/api/diagrams/${diagramId}`);
  expect(answer.status()).toBe(200);
  const { document } = (await answer.json()) as { document: { schema: StoredSchema } };
  const { tables, relationships, notes, groups, enums } = document.schema;
  return [tables, relationships, notes, groups, enums].map((objects) => objects.length);
}

async function openDiagram(page: Page, diagramId: string) {
  await page.goto(`/d/${diagramId}`);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await expectTablesInStatusBar(page, 0);
}

test("AL-01.4 a patch imported into an open empty diagram reaches the other browser, and one undo takes it back in both", async ({
  page,
  browser,
  server,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/tools/ai-prompts");
  await choosePrompt(page, "JSON", "PostgreSQL");
  const { text } = await exampleAnswer(page, "JSON");
  const diagramId = await storeDiagram(page.request, { name: "Shop", dialect: "postgresql" });
  await openDiagram(page, diagramId);
  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  await otherPage.setViewportSize(viewport);
  await openDiagram(otherPage, diagramId);

  await importCodeBlock(page, text);
  for (const openPage of [page, otherPage]) {
    await expectTablesInStatusBar(openPage, 2);
    await openPage.keyboard.press("Shift+1");
    await expect(openPage.locator("[data-table-node]")).toHaveCount(2);
    await expect(openPage.locator("[data-note-node]")).toContainText(
      "An order belongs to one customer.",
    );
    await expect(openPage.locator("[data-group-region]")).toHaveCount(1);
  }
  await expect.poll(() => storedCounts(page, diagramId)).toEqual([2, 1, 1, 1, 1]);

  await undoLastChange(page);
  for (const openPage of [page, otherPage]) {
    await expectTablesInStatusBar(openPage, 0);
    await expect(openPage.locator("[data-note-node]")).toHaveCount(0);
    await expect(openPage.locator("[data-group-region]")).toHaveCount(0);
  }
  await expect.poll(() => storedCounts(page, diagramId)).toEqual([0, 0, 0, 0, 0]);
  await otherPage.context().close();
});
