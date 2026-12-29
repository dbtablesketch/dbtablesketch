// Steps of the tests of Take to your AI (AI-10), on both canvases and both builds.
import { expect, type Page } from "@playwright/test";

export const takeToAiDialog = (page: Page) => page.getByRole("dialog", { name: "Take to your AI" });
export const questionField = (page: Page) =>
  takeToAiDialog(page).getByRole("textbox", { name: "Your question" });
export const takenText = (page: Page) =>
  takeToAiDialog(page).getByRole("textbox", { name: "The text" });
export const takenSize = (page: Page) => takeToAiDialog(page).locator("[data-take-to-ai-size]");
export const takenCopyStatus = (page: Page) => takeToAiDialog(page).locator("[data-copy-status]");
export const copyTaken = (page: Page) =>
  takeToAiDialog(page).getByRole("button", { name: /^(Copy|Copied)$/ });
export const scopeChoice = (page: Page, name: "Selection" | "Whole diagram") =>
  takeToAiDialog(page).getByRole("radio", { name: new RegExp(`^${name}`) });

/** Exactly what is shown as the text. */
export const readTakenText = (page: Page): Promise<string> =>
  takenText(page).evaluate((element) => element.textContent ?? "");

/** The dialog is open and has its text. */
export async function expectTakenText(page: Page): Promise<void> {
  await expect(takeToAiDialog(page)).toBeVisible();
  // The first time the core that writes it may still be on its way.
  await expect(takenText(page)).toContainText("MY QUESTION", { timeout: 20_000 });
  await expect(copyTaken(page)).toBeEnabled();
}

/** Opens the dialog by its keys and waits for the text. */
export async function openTakeToAi(page: Page): Promise<void> {
  await page.keyboard.press("Alt+k");
  await expectTakenText(page);
}

/** The names of the tables in a text, sorted. */
export function takenTables(text: string): string[] {
  const schemaText = text.split("\nTHE SCHEMA\n")[1] ?? "";
  const tablesSection = schemaText.split("\n## Tables\n")[1]?.split("\n## ")[0] ?? "";
  return [...tablesSection.matchAll(/^### (.+)$/gm)].map((match) => match[1]!).sort();
}

export const readClipboard = (page: Page): Promise<string> =>
  page.evaluate(() => navigator.clipboard.readText());

// --- The chat's answer (AI-10.4 to AI-10.6) ---

export const answerField = (page: Page) =>
  takeToAiDialog(page).getByRole("textbox", { name: "The answer" });
export const showChanges = (page: Page) =>
  takeToAiDialog(page).getByRole("button", { name: "Show changes" });
/** What was found in the answer in place of changes that run. */
export const answerFinding = (page: Page) => takeToAiDialog(page).locator("[data-answer-finding]");
/** A review of an answer has this title, and its undo step this name. */
export const answerReviewTitle = "Changes from an answer";
export const answerUndoLabel = "Apply changes from an answer";

/** Pastes an answer into the open dialog and asks for its changes. */
export async function showChangesOf(page: Page, answer: string): Promise<void> {
  await answerField(page).fill(answer);
  await showChanges(page).click();
}
