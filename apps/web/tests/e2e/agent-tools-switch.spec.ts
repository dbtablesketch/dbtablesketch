// The switch of the tools for an agent in the browser (MC-08.7), in Preferences: on at first, kept in
// this browser, and off it takes every page's tools away at once. What an admin turns off:
// tests/server/agent-tools-switch.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  browserWithTools,
  callKeptTool,
  expectNoTool,
  expectTool,
  followToolCode,
  giveTestTool,
  hasBrowserTools,
  helloCount,
  keepTool,
  listedToolNames,
  testToolName,
  whenPrefetched,
} from "./agent-tools-pages";
import { openSample, sides } from "./canvas-behavior-pages";
import { createEmptyDiagram } from "./diagram-files";
import {
  agentToolsSwitch,
  closePreferences,
  openPreferences,
  preferencesDialog,
} from "./preferences-pages";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

const listAddress = `${basePath}/`;

for (const side of sides) {
  test(`MC-08.7 Preferences has the switch, on at first and remembered (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await openPreferences(page);
    await expect(preferencesDialog(page).getByRole("heading", { name: "AI agents" })).toBeVisible();
    await expect(agentToolsSwitch(page)).toBeChecked();
    await expect(agentToolsSwitch(page)).toHaveAccessibleDescription(/until you click Apply/);
    await agentToolsSwitch(page).uncheck();
    await closePreferences(page);

    await openSample(page, side);
    await openPreferences(page);
    await expect(agentToolsSwitch(page)).not.toBeChecked();
  });
}

test("MC-08.7 off, the open diagram and another tab lose their tools at once, and on they are back", async ({
  page,
}) => {
  await giveTestTool(page);
  await createEmptyDiagram(page, { listAddress, diagramName: "Switched" });
  await expectTool(page, testToolName);
  await keepTool(page, testToolName);
  const otherTab = await page.context().newPage();
  await otherTab.goto(`${basePath}/tools`);
  await expectTool(otherTab, "open_schema");

  await openPreferences(page);
  await agentToolsSwitch(page).uncheck();
  await expect.poll(() => listedToolNames(page)).toEqual([]);
  await expectNoTool(otherTab, "open_schema");
  expect(await callKeptTool(page, { name: "Ada" })).toMatch(
    /^(tool_gone: |refused by the browser$)/,
  );
  expect(await helloCount(page)).toBe(0);

  await agentToolsSwitch(page).check();
  await expectTool(page, testToolName);
  await expectTool(page, "open_schema");
  await expectTool(otherTab, "open_schema");
});

test("MC-08.7 turned off on the start page, no page offers a tool or loads its code", async ({
  page,
}) => {
  await page.goto(listAddress);
  await expectTool(page, "open_schema");
  await page.getByRole("button", { name: "Preferences", exact: true }).click();
  await agentToolsSwitch(page).uncheck();
  await expectNoTool(page, "open_schema");

  const laterPage = await page.context().newPage();
  await giveTestTool(laterPage);
  const scriptsWithToolCode = followToolCode(laterPage);
  const expectNothingOffered = async () => {
    await whenPrefetched(laterPage);
    await laterPage.waitForLoadState("networkidle");
    expect(await hasBrowserTools(laterPage)).toBe(true);
    expect(await listedToolNames(laterPage)).toEqual([]);
    expect(await scriptsWithToolCode()).toEqual([]);
  };
  await laterPage.goto(listAddress);
  await expectNothingOffered();
  await laterPage.goto(`${basePath}/tools`);
  await expectNothingOffered();
  await createEmptyDiagram(laterPage, { listAddress, diagramName: "Without tools" });
  await expectNothingOffered();
});
