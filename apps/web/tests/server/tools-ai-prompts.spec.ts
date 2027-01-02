// The page with prompts for an AI chat on the server build (AL-01), against the real binary: it
// works signed out, its links are the server's own, and only Save creates a diagram there.
import type { Page } from "@playwright/test";

import { readClipboardText } from "../e2e/clipboard-steps";
import { readBrowserStorageText, watchRequestTexts } from "../e2e/diagram-links-pages";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import { expectNoAxeViolations } from "../e2e/manage-access-pages";
import {
  choosePrompt,
  comparableDiagram,
  copyPromptButton,
  exampleAnswer,
  importCodeBlock,
  openDiagramForLongAnswer,
  promptText,
} from "../e2e/tools-ai-prompts-pages";
import { setUpThroughApi } from "./account-steps";
import { storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";

const kinds = ["SQL", "JSON"] as const;
/** A server diagram's editor, not the playground's. */
const editorAddress = /^http:\/\/[^/]+\/d\/[^/?#]+$/;

async function diagramsOnServer(page: Page): Promise<unknown[]> {
  const answer = await page.request.get("/api/diagrams");
  expect(answer.status()).toBe(200);
  return (await answer.json()) as unknown[];
}

/** Saves the open diagram and reads what the server has of it. */
async function saveOnServer(page: Page) {
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  const diagramId = new URL(page.url()).pathname.split("/").at(-1);
  const readTables = async () => (await storedDocument(page, diagramId)).document.schema.tables;
  await expect.poll(async () => (await readTables()).length).toBe(2);
  return comparableDiagram(JSON.stringify((await storedDocument(page, diagramId)).document));
}

test("AL-01.1 AL-01.2 AL-01.6 signed out, the page gives prompts for this server and copies them", async ({
  page,
  context,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/tools");
  await page.getByRole("link", { name: "AI prompts" }).click();
  await expect(page).toHaveURL(/\/tools\/ai-prompts$/);
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true", {
    timeout: 20_000,
  });
  const requestTexts = watchRequestTexts(page);
  for (const [kind, linkKey] of [
    ["SQL", "ddl"],
    ["JSON", "patch"],
  ] as const) {
    await choosePrompt(page, kind, "PostgreSQL");
    const { link } = await exampleAnswer(page, kind);
    const linkStart = `${new URL(server.origin).origin}/?driver=pgsql#${linkKey}=`;
    expect(link.startsWith(linkStart), link).toBe(true);
    await copyPromptButton(page).click();
    await expect(copyPromptButton(page)).toHaveText("Copied");
    expect(await readClipboardText(page)).toBe(await promptText(page).inputValue());
  }
  expect(requestTexts).toEqual([]);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expectNoAxeViolations(page, `the AI prompts (${colorScheme})`);
  }
});

for (const kind of kinds) {
  test(`AL-01.4 AL-01.5 signed in, a link with ${kind} creates nothing on the server before Save, and its code block imports as the same diagram`, async ({
    page,
  }) => {
    await setUpThroughApi(page.request);
    const creatingRequests: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && new URL(request.url()).pathname === "/api/diagrams") {
        creatingRequests.push(request.url());
      }
    });
    await page.goto("/tools/ai-prompts");
    await choosePrompt(page, kind, "PostgreSQL");
    const { text, link } = await exampleAnswer(page, kind);

    await page.goto(link);
    await expect(page).toHaveURL(editorAddress);
    await expectTablesInStatusBar(page, 2);
    expect(await readBrowserStorageText(page)).not.toContain("customers");
    expect(creatingRequests).toEqual([]);
    expect(await diagramsOnServer(page)).toEqual([]);
    const opened = await saveOnServer(page);
    expect(await diagramsOnServer(page)).toHaveLength(1);

    await page.goto("/tools/ai-prompts");
    await choosePrompt(page, kind, "PostgreSQL");
    await openDiagramForLongAnswer(page, "PostgreSQL");
    await importCodeBlock(page, text);
    await expectTablesInStatusBar(page, 2);
    expect(await saveOnServer(page)).toEqual(opened);
  });
}

test("AL-01.5 on the server a link of another kind, or with two parts, opens nothing", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/tools/ai-prompts");
  await choosePrompt(page, "SQL", "MySQL");
  const { link } = await exampleAnswer(page, "SQL");
  for (const wrongLink of [link.replace("#ddl=", "#sql="), `${link}&patch=%7B%7D`]) {
    await page.goto("/tools");
    await page.goto(wrongLink);
    await expect(page.locator("[data-link-problem]")).toHaveText("This link could not be opened.");
  }
  expect(await diagramsOnServer(page)).toEqual([]);
});
