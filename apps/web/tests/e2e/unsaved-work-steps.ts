// Work that was never saved, on the start page (PG-08.11), as steps with their checks: the static build
// and a server's playground run the same ones. Every step needs a browser that is new to the app.
import { expect, type Page } from "@playwright/test";

import type { BrowserDiagrams } from "./browser-diagrams";
import { hasRecoveryDraft } from "./browser-storage";
import { saveInBrowser } from "./diagram-files";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";

export const unsavedWorkList = (page: Page) => page.getByRole("list", { name: "Not saved yet" });
export const savedDiagramList = (page: Page) => page.getByRole("list", { name: "Your diagrams" });
export const statusBar = (page: Page) => page.getByTestId("status-bar");

/** A new diagram from the start page, which nothing saves before the first Save. */
export async function createUnsavedDiagram(
  page: Page,
  diagramName: string,
  diagrams: BrowserDiagrams,
): Promise<void> {
  await page.goto(diagrams.listAddress);
  await page.getByRole("button", { name: "New diagram" }).click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(diagramName);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
  await expect(saveStatus(page)).toHaveText("not saved yet");
}

/**
 * An untouched new diagram opens again after a reload, still unsaved (PG-08.12): the browser asks
 * nothing, no draft is kept and the start page lists nothing.
 */
export async function reloadUntouchedDiagram(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  const questions: string[] = [];
  page.on("dialog", (dialog) => {
    questions.push(dialog.type());
    void dialog.accept();
  });
  await createUnsavedDiagram(page, "Shop orders", diagrams);
  const diagramId = new URL(page.url()).pathname.split("/").pop() ?? "";
  // Twice, since the second one starts from a page that was itself loaded again.
  for (let reloadCount = 0; reloadCount < 2; reloadCount += 1) {
    await page.reload();
    await expect(page.getByTestId("editor-title")).toHaveText("Shop orders");
    await expect(saveStatus(page)).toHaveText("not saved yet");
    await expect(page.getByTestId("recovery-offer")).toHaveCount(0);
  }
  expect(questions).toEqual([]);
  expect(await hasRecoveryDraft(page, diagramId, diagrams)).toBe(false);

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await expect(unsavedWorkList(page)).toHaveCount(0);
}

/** The same with one table in it, once its recovery draft is written. */
export async function drawWithoutSaving(
  page: Page,
  diagramName: string,
  diagrams: BrowserDiagrams,
): Promise<void> {
  await createUnsavedDiagram(page, diagramName, diagrams);
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(statusBar(page)).toContainText("1 table");
  const diagramId = new URL(page.url()).pathname.split("/").pop() ?? "";
  await expect.poll(() => hasRecoveryDraft(page, diagramId, diagrams)).toBe(true);
}

/** Closes the tab as it is and comes back to the start page in a new one. */
export async function closeTabAndComeBack(page: Page, diagrams: BrowserDiagrams): Promise<Page> {
  const context = page.context();
  await page.close({ runBeforeUnload: false });
  const nextPage = await context.newPage();
  await nextPage.goto(diagrams.listAddress);
  return nextPage;
}

/** The work is listed after the tab was closed, opens as it was, and leaves the list once saved. */
export async function openUnsavedWorkAgain(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await drawWithoutSaving(page, "Shop orders", diagrams);
  const nextPage = await closeTabAndComeBack(page, diagrams);

  await expect(unsavedWorkList(nextPage).getByRole("listitem")).toHaveCount(1);
  const card = unsavedWorkList(nextPage).getByRole("listitem");
  await expect(card).toContainText("Shop orders");
  await expect(card).toContainText("not saved yet");
  await expect(card).toContainText("1 table");
  await expect(card).toContainText(/changed (now|\d+ )/);
  await expect(savedDiagramList(nextPage)).toHaveCount(0);

  await card.getByRole("link", { name: "Shop orders" }).click();
  await expect(nextPage.getByTestId("editor-title")).toHaveText("Shop orders");
  await expect(statusBar(nextPage)).toContainText("1 table");
  await expect(saveStatus(nextPage)).toHaveText("not saved yet");
  await expect(nextPage.getByTestId("recovery-offer")).toHaveCount(0);
  await expect(nextPage).not.toHaveURL(/recover/);

  await saveInBrowser(nextPage);
  await nextPage.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(savedDiagramList(nextPage).getByRole("heading")).toHaveText(["Shop orders"]);
  await expect(unsavedWorkList(nextPage)).toHaveCount(0);
}

/** Discard asks first, and what is discarded does not come back. */
export async function discardUnsavedWork(page: Page, diagrams: BrowserDiagrams): Promise<void> {
  await drawWithoutSaving(page, "Shop orders", diagrams);
  const nextPage = await closeTabAndComeBack(page, diagrams);
  const question = nextPage.getByRole("dialog", { name: 'Discard "Shop orders"?' });

  await nextPage.getByRole("button", { name: "Discard Shop orders" }).click();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toBeHidden();
  await expect(unsavedWorkList(nextPage).getByRole("listitem")).toHaveCount(1);

  await nextPage.getByRole("button", { name: "Discard Shop orders" }).click();
  await question.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(question).toBeHidden();
  await expect(unsavedWorkList(nextPage)).toHaveCount(0);
  await nextPage.reload();
  await expect(nextPage.getByRole("button", { name: "New diagram" })).toBeVisible();
  await expect(nextPage.getByText("No diagrams in this browser yet")).toBeVisible();
  await expect(unsavedWorkList(nextPage)).toHaveCount(0);
}
