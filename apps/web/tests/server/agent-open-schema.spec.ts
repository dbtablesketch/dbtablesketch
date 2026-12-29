// `open_schema` on the server build (MC-08.5), against the real binary: signed in it opens a draft
// that only Save stores, signed out it draws in the playground, and an empty diagram that others
// have open too is filled for everybody.
import type { Page } from "@playwright/test";

import { browserWithTools, callTool, expectNoTool, expectTool } from "../e2e/agent-tools-pages";
import { linkMarker, linkSql, watchRequestTexts } from "../e2e/diagram-links-pages";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import { setUpThroughApi } from "./account-steps";
import { storeDiagram } from "./dashboard-pages";
import { pageInAnotherBrowser } from "./diagram-steps";
import { setPlaygroundOpen } from "./playground-pages";
import { expect, test } from "./server-fixture";

const viewport = { width: 1600, height: 1000 };
test.use({ launchOptions: browserWithTools, viewport });

const toolName = "open_schema";
const editorAddress = /^http:\/\/[^/]+\/d\/[^/?#]+$/;
const playgroundEditorAddress = /\/draw\/d\/[^/?#]+$/;

async function openSchemaFrom(page: Page, address: string) {
  await page.goto(address);
  await expectTool(page, toolName);
  return callTool(page, toolName, { ddl: linkSql });
}

async function storedDiagramCount(page: Page): Promise<number> {
  const answer = await page.request.get("/api/diagrams");
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as unknown[]).length;
}

for (const address of ["/", "/tools"]) {
  test(`MC-08.5 signed in, a schema opens from ${address} as a draft that only Save stores`, async ({
    page,
  }) => {
    await setUpThroughApi(page.request);
    const requestTexts = watchRequestTexts(page);
    expect(await openSchemaFrom(page, address)).toContain("Nothing is saved yet");
    await expect(page).toHaveURL(editorAddress);
    await expectTablesInStatusBar(page, 2);
    expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
    expect(await storedDiagramCount(page)).toBe(0);

    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
    expect(await storedDiagramCount(page)).toBe(1);
  });
}

for (const address of ["/draw", "/tools"]) {
  test(`MC-08.5 signed out, a schema opens from ${address} in the playground, not saved`, async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    const requestTexts = watchRequestTexts(page);
    expect(await openSchemaFrom(page, address)).toContain("new PostgreSQL diagram with 2 tables");
    await expect(page).toHaveURL(playgroundEditorAddress);
    await expectTablesInStatusBar(page, 2);
    await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
    expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  });
}

test("MC-08.5 signed out with the playground closed, the agent is told to have the person sign in", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await setPlaygroundOpen(request, false);
  expect(await openSchemaFrom(page, "/tools")).toMatch(/^sign_in_first: /);
  await expect(page).toHaveURL(/\/tools$/);
});

test("MC-08.5 an empty diagram two people have open is filled for both, and then takes no other schema", async ({
  page,
  browser,
  server,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Shop", dialect: "postgresql" });
  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  await otherPage.setViewportSize(viewport);
  for (const openPage of [page, otherPage]) {
    await openPage.goto(`/d/${diagramId}`);
    await expect(openPage.getByTestId("saved-state")).toHaveText(/^saved /);
    await expectTool(openPage, toolName);
  }

  expect(await callTool(page, toolName, { ddl: linkSql })).toContain("now has 2 tables");
  for (const openPage of [page, otherPage]) {
    await expectTablesInStatusBar(openPage, 2);
    await expectNoTool(openPage, toolName);
  }
  await otherPage.context().close();
});
