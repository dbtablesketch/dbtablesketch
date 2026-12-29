// Steps on the page with prompts for an AI chat (AL-01), shared by the specs of the static and the
// server build. The example in a prompt stands for a chat's answer: its text and its link.
import { expect, type Page } from "@playwright/test";

import type { Diagram } from "@dbtablesketch/core-protocol";

import { withNumberedIds } from "../../src/lib/features/diagram-links/numbered-ids.ts";
import { choosePastedText, importReading } from "./import-dialog-pages";
import { toolDialect } from "./tools-pages";

export type PromptKind = "SQL" | "JSON";

const kindLabels: Record<PromptKind, RegExp> = {
  SQL: /^Tables, as SQL/,
  JSON: /^A whole diagram/,
};
const linkKeys: Record<PromptKind, string> = { SQL: "ddl", JSON: "patch" };

export const promptText = (page: Page) => page.getByRole("textbox", { name: "Prompt" });
export const promptKind = (page: Page, kind: PromptKind) =>
  page.getByRole("radio", { name: kindLabels[kind] });
export const copyPromptButton = (page: Page) =>
  page.getByRole("button", { name: /^(Copy|Copied)$/ });
export const promptCopyStatus = (page: Page) => page.locator("[data-copy-status]");

/** Shows the prompt of a kind for a database. */
export async function choosePrompt(page: Page, kind: PromptKind, dialectName: string) {
  await promptKind(page, kind).check({ force: true });
  await toolDialect(page).selectOption(dialectName);
  await expect(promptText(page)).toHaveValue(new RegExp(`^Design a ${dialectName} database `));
  await expect(promptText(page)).toHaveValue(new RegExp(`\\nThis ${kind}:\\n`));
}

/** The example of the prompt that is shown: what a chat writes, and the link it answers with. */
export async function exampleAnswer(page: Page, kind: PromptKind) {
  const prompt = await promptText(page).inputValue();
  const [, text = "", link = ""] =
    /\nThis (?:SQL|JSON):\n([\s\S]+)\ngives this link:\n(\S+)\n/.exec(prompt) ?? [];
  expect(text).not.toBe("");
  expect(link).toContain(`#${linkKeys[kind]}=`);
  return { text, link };
}

/** The new, empty diagram the page's way for a long answer opens. */
export async function openDiagramForLongAnswer(page: Page, dialectName: string) {
  await page.getByRole("link", { name: `Open a new ${dialectName} diagram` }).click();
  await expect(
    page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` }),
  ).toBeVisible();
}

/** Pastes a chat's code block, fences included, into Import. */
export async function importCodeBlock(page: Page, text: string) {
  await importReading(await choosePastedText(page, `\`\`\`\n${text}\n\`\`\`\n`));
}

/** A saved file's schema and layout, to compare with another file's: only their ids may differ. */
export const comparableDiagram = (fileText: string) =>
  withNumberedIds(JSON.parse(fileText) as Diagram);
