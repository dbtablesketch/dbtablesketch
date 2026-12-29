// The page's tools in a browser that has them (MC-08.1, MC-08.6): they come and go with the page and
// the diagram, whatever the tools are. The app's own tools have spec files of their own.
import { expect, test } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import {
  browserWithTools,
  callKeptTool,
  callTool,
  expectNoTool,
  expectTool,
  followToolCode,
  giveTestTool,
  hasBrowserTools,
  helloCount,
  keepTool,
  stopGivingTestTool,
  testToolName,
  whenPrefetched,
} from "./agent-tools-pages";
import { createEmptyDiagram } from "./diagram-files";
import { firstVisitAnswered } from "./first-visit-answered";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

test("MC-08.1 the start page offers a tool, an agent calls it, and it is gone after leaving", async ({
  page,
}) => {
  const scriptsWithToolCode = followToolCode(page);
  await giveTestTool(page);
  await page.goto(`${basePath}/`);
  await expectTool(page, testToolName);
  expect(await callTool(page, testToolName, { name: "Ada" })).toBe("Hello Ada");
  expect(await scriptsWithToolCode()).not.toEqual([]);

  await keepTool(page, testToolName);
  await stopGivingTestTool(page);
  await page.locator(`a[href$="/tools/sql-to-diagram"]`).first().click();
  await expect(page).toHaveURL(`${basePath}/tools/sql-to-diagram`);
  await expectNoTool(page, testToolName);
  expect(await callKeptTool(page, { name: "Ada" })).toMatch(
    /^(tool_gone: |refused by the browser$)/,
  );
  expect(await helloCount(page)).toBe(1);
});

test("MC-08.1 the tools pages offer tools", async ({ page }) => {
  await giveTestTool(page);
  await page.goto(`${basePath}/tools`);
  await expectTool(page, testToolName);
  expect(await callTool(page, testToolName, { name: "Grace" })).toBe("Hello Grace");
});

test("MC-08.1 a diagram offers its tools while it is on the screen", async ({ page }) => {
  await giveTestTool(page);
  await createEmptyDiagram(page, { listAddress: `${basePath}/`, diagramName: "With tools" });
  await expectTool(page, testToolName);
  await keepTool(page, testToolName);

  // The editor stays open behind its docs, but nobody sees it there.
  await page.getByRole("banner").getByRole("link", { name: "Docs", exact: true }).click();
  await expect(page).toHaveURL(/\/docs$/);
  await expectNoTool(page, testToolName);
  expect(await callKeptTool(page, { name: "Ada" })).toMatch(
    /^(tool_gone: |refused by the browser$)/,
  );
  expect(await helloCount(page)).toBe(0);
  await page.goBack();
  await expectTool(page, testToolName);

  await stopGivingTestTool(page);
  await page.goBack();
  await expect(page).toHaveURL(`${basePath}/`);
  await expectNoTool(page, testToolName);
});

test("MC-08.6 a page that is no secure context gets no tool, no code and no error", async ({
  page,
}) => {
  // The app as a server without HTTPS gives it: another host, answered by the test's own server.
  const plainOrigin = "http://diagrams.example";
  await page.route(`${plainOrigin}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({
      response: await route.fetch({ url: `${appOrigin}${pathname}${search}` }),
    });
  });
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  const scriptsWithToolCode = followToolCode(page);
  await page.addInitScript(({ name, value }) => {
    localStorage.setItem(name, value);
  }, firstVisitAnswered);
  await giveTestTool(page);
  await page.goto(`${plainOrigin}${basePath}/`);
  await expect(page.getByRole("button", { name: "New diagram" }).first()).toBeVisible();
  await whenPrefetched(page);
  expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
  expect(await hasBrowserTools(page)).toBe(false);
  expect(await scriptsWithToolCode()).toEqual([]);
  expect(problems).toEqual([]);
});
