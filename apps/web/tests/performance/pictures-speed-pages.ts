// Shared steps of the tests about the thumbnail and the share image of a very large diagram (PF-04.1).
import type { Page } from "@playwright/test";

import { generateDiagram } from "../e2e/canvas-diagrams";
import { codeText, showView } from "../e2e/code-mode-pages";
import { setUpThroughApi } from "../server/account-steps";
import { expect } from "../server/server-fixture";
import { setVisibility } from "../server/sharing-steps";
import { saveViewAt } from "./canvas-speed-pages";
import { budget, openLargeText } from "./live-speed-pages";

/** Opens the stored text again, so that the next change is the first one and is drawn at once. */
async function openAgain(page: Page, diagramId: string, tableCount: number): Promise<void> {
  // The connection of the page before is gone by then: nobody else is here.
  await page.goto("about:blank");
  await page.waitForTimeout(1000);
  await page.goto(`/d/${diagramId}`);
  await expect(page.getByTestId("status-bar")).toContainText(`${tableCount + 1} tables`, {
    timeout: 60_000,
  });
  await showView(page, "Split");
  await expect(codeText(page)).not.toHaveAttribute("aria-readonly", "true");
  // The first reading of the text ends before the measurement.
  await page.waitForTimeout(3000);
}

/**
 * Opens the large text in a diagram that nobody else has open, with its first change still to come.
 * Answers the diagram's id.
 */
export async function openForPictures(
  page: Page,
  visibility: "private" | "public",
): Promise<string> {
  await setUpThroughApi(page.request);
  const { id, text } = generateDiagram(1, {});
  const created = await page.request.post("/api/diagrams", {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await openLargeText(page, id, budget.manyTablesCount);
  if (visibility === "public") {
    await setVisibility(page.request, "public", id);
  }
  // At a zoom where the table can be taken by its header.
  await saveViewAt(page, id, budget.manyTablesCount, 1);
  await openAgain(page, id, budget.manyTablesCount);
  return id;
}
