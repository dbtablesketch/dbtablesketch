// `open_schema` on the static build (MC-08.5): an agent's schema opens as a new diagram that nothing
// saves, or fills the empty one that is open. On a server: tests/server/agent-open-schema.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  browserWithTools,
  callTool,
  expectNoTool,
  expectTool,
  giveTestTool,
  hasBrowserTools,
  listedToolNames,
  testToolName,
  whenPrefetched,
} from "./agent-tools-pages";
import { createEmptyDiagram } from "./diagram-files";
import {
  linkChanges,
  linkDbml,
  linkMarker,
  linkSql,
  readBrowserStorageText,
  watchRequestTexts,
} from "./diagram-links-pages";
import { expectTablesInStatusBar, undoLastChange } from "./import-dialog-pages";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

const toolName = "open_schema";
const listAddress = `${basePath}/`;
const editorAddress = new RegExp(`${basePath}/d/[^/?#]+$`);
const schemaLog = (page: Page) =>
  page.getByRole("dialog", { name: "Diagram opened by an agent in your browser" });
const wrongDbml = "Table users {\n  id int [pk\n}";

async function openSchemaFrom(page: Page, address: string, input: object) {
  await page.goto(address);
  await expectTool(page, toolName);
  return callTool(page, toolName, input);
}

test("MC-08.5 SQL opens from the start page as a new diagram that is not saved", async ({
  page,
}) => {
  const requestTexts = watchRequestTexts(page);
  const answer = await openSchemaFrom(page, listAddress, { ddl: linkSql });
  expect(answer).toContain("new PostgreSQL diagram with 2 tables");
  expect(answer).toContain("Nothing is saved yet");
  await expect(page).toHaveURL(editorAddress);
  await expectTablesInStatusBar(page, 2);
  await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
  expect(await readBrowserStorageText(page)).not.toContain(linkMarker);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  // The diagram has objects, so there is no room for another schema.
  await expectNoTool(page, toolName);

  await page.goto(listAddress);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
});

for (const { schemaName, address, input } of [
  { schemaName: "DBML", address: "tools", input: { dbml: linkDbml, dialect: "mariadb" } },
  {
    schemaName: "a patch",
    address: "tools/sql-to-diagram",
    input: { patch: JSON.parse(linkChanges) as object, dialect: "mariadb" },
  },
]) {
  test(`MC-08.5 ${schemaName} opens from /${address} for the database the agent names`, async ({
    page,
  }) => {
    const answer = await openSchemaFrom(page, `${basePath}/${address}`, input);
    expect(answer).toContain("new MariaDB diagram with 2 tables");
    await expect(page).toHaveURL(editorAddress);
    await expectTablesInStatusBar(page, 2);
    await expect(
      page.getByRole("button", { name: "Dialect: MariaDB. Change the dialect" }),
    ).toBeVisible();
    await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
  });
}

test("MC-08.5 what was skipped is told to the agent and shown to the person", async ({ page }) => {
  const ddl = `${linkSql}\nCREATE VIEW ids AS SELECT id FROM posts;`;
  const answer = await openSchemaFrom(page, listAddress, { ddl });
  expect(answer).toContain("Not kept as written (1):\n- Line 3: ");
  await expect(schemaLog(page)).toContainText("Line 3");
});

test("MC-08.5 a schema that cannot be read answers its line and opens nothing", async ({
  page,
}) => {
  const answer = await openSchemaFrom(page, listAddress, { dbml: wrongDbml });
  expect(answer).toMatch(/^not_opened: Line \d+, column \d+: /);
  expect(await callTool(page, toolName, { ddl: linkSql, dbml: linkDbml })).toMatch(
    /^wrong_input: .*ddl and dbml/,
  );
  await expect(page).toHaveURL(listAddress);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await expectTool(page, toolName);
});

test("MC-08.5 the open, empty diagram is filled in one step, and offers the tool again after undo", async ({
  page,
}) => {
  await createEmptyDiagram(page, { listAddress, diagramName: "Shop" });
  await expectTool(page, toolName);
  const address = page.url();
  expect(await callTool(page, toolName, { dbml: wrongDbml })).toMatch(/^not_opened: Line \d+/);
  await expectTablesInStatusBar(page, 0);

  const answer = await callTool(page, toolName, { ddl: linkSql });
  expect(answer).toContain("The open PostgreSQL diagram was empty and now has 2 tables");
  expect(page.url()).toBe(address);
  await expect(page.getByTestId("editor-title")).toHaveText("Shop");
  await expectTablesInStatusBar(page, 2);
  await expectNoTool(page, toolName);

  await undoLastChange(page);
  await expectTablesInStatusBar(page, 0);
  await expectTool(page, toolName);
});

test("MC-08.5 a diagram with a note and no table is not empty", async ({ page }) => {
  await giveTestTool(page);
  const patch = { ops: [{ op: "note.add", note: { id: "note", content: "Later" } }] };
  expect(await openSchemaFrom(page, listAddress, { patch })).toContain("0 tables");
  await expect(page).toHaveURL(editorAddress);
  await expect(page.locator("[data-note-node]")).toHaveCount(1);
  await expectTool(page, testToolName);
  await expectNoTool(page, toolName);
});

test("MC-08.1 the design preview's tools pages offer nothing", async ({ page }) => {
  await giveTestTool(page);
  await page.goto(`${basePath}/design-preview/tools`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await whenPrefetched(page);
  expect(await hasBrowserTools(page)).toBe(true);
  expect(await listedToolNames(page)).toEqual([]);
});
