// The whole way of Take to your AI on a diagram that is kept in the browser: the static build's and a
// server's playground's.
import { expect, type Page } from "@playwright/test";

import { shopFileText } from "./answer-fixtures";
import type { BrowserDiagrams } from "./browser-diagrams";
import { readSavedDocumentText } from "./browser-storage";
import { saveInBrowser, withoutFileSystemAccess } from "./diagram-files";
import { expectTablesInStatusBar } from "./import-dialog-pages";
import {
  applyReviewed,
  askAndPaste,
  lookAtReview,
  undoApplied,
  wishedTables,
} from "./take-to-ai-whole-steps";

type SavedDocument = {
  schema: { tables: { id: string; name: string }[] };
  layout: { tables: Record<string, { x: number; y: number }> };
};

const shopText = shopFileText("postgresql");
const { id: shopId } = JSON.parse(shopText) as { id: string };

/** Copy, ask, paste, look, apply, undo, redo and save, on the online shop from a file. */
export async function takeShopToAiAndBack(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withoutFileSystemAccess(page);
  await page.goto(diagrams.listAddress);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "online-shop.dbts.json",
    mimeType: "application/json",
    buffer: Buffer.from(shopText),
  });
  await expect(page).toHaveURL(diagrams.diagramAddress(shopId));
  await expectTablesInStatusBar(page, 17);

  await askAndPaste(page);
  const places = await lookAtReview(page);
  await applyReviewed(page, places);
  await expectTablesInStatusBar(page, 19);
  await undoApplied(page);
  await expectTablesInStatusBar(page, 17);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expectTablesInStatusBar(page, 19);

  await saveInBrowser(page);
  const savedText = await readSavedDocumentText(page, shopId, diagrams);
  const { schema, layout } = JSON.parse(savedText ?? "") as SavedDocument;
  for (const name of wishedTables) {
    const table = schema.tables.find((candidate) => candidate.name === name);
    // The chat's own id for it is not kept.
    expect(table?.id).not.toMatch(/^new_/);
    expect(layout.tables[table?.id ?? ""], name).toMatchObject(places[name]);
  }
}
