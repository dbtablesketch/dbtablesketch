// The tools pages at their own addresses without a network (PG-18.2), and the app in a window of its
// own, as when it is installed, after the whole browser was closed.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "@playwright/test";

import { createEmptyDiagram, saveInBrowser } from "../e2e/diagram-files";
import { linkSql } from "../e2e/diagram-links-pages";
import { firstVisitAnswered } from "../e2e/first-visit-answered";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import { choosePrompt, exampleAnswer } from "../e2e/tools-ai-prompts-pages";
import { createDiagramButton, toolCounts, toolText } from "../e2e/tools-pages";
import { appBasePath } from "./app-versions";
import { expect, test } from "./offline-app-test";
import { offlineAppDiagrams, waitForWorker } from "./offline-app-steps";
import { endVisitAndGoOffline, expectNothingAsked, openTabOffline } from "./offline-visit-steps";

const editorAddress = new RegExp(`${appBasePath}/d/[^/?#]+$`);

test("PG-18.2 SQL to diagram opens at its address without a network and makes a diagram that stays", async ({
  appServer,
  context,
  page,
}) => {
  await page.goto(offlineAppDiagrams.listAddress);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const offlinePage = await openTabOffline(context, `${appBasePath}/tools/sql-to-diagram`);
  await toolText(offlinePage).fill(linkSql);
  await expect(toolCounts(offlinePage)).toContainText("2 tables");
  await createDiagramButton(offlinePage).click();
  await expect(offlinePage).toHaveURL(editorAddress);
  await expectTablesInStatusBar(offlinePage, 2);
  await expect(offlinePage.getByTestId("saved-state")).toHaveText(/^saved/);
  await offlinePage.reload();
  await expectTablesInStatusBar(offlinePage, 2);
  expectNothingAsked(timeOffline);
});

// No page loads the code of this one ahead: only the worker has it.
test("PG-18.2 AI prompts opens at its address without a network, and so does a link its prompt makes", async ({
  appServer,
  context,
  page,
}) => {
  await page.goto(offlineAppDiagrams.listAddress);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const promptsPage = await openTabOffline(context, `${appBasePath}/tools/ai-prompts`);
  await choosePrompt(promptsPage, "SQL", "PostgreSQL");
  const { link } = await exampleAnswer(promptsPage, "SQL");
  expect(link.startsWith(appServer.appAddress)).toBe(true);

  const linkPage = await openTabOffline(context, link);
  await expect(linkPage).toHaveURL(editorAddress);
  await expect(linkPage.getByTestId("status-bar")).toContainText(/(^|\D)[1-9]\d* tables/);
  expectNothingAsked(timeOffline);
});

test("PG-18.2 the app starts without a network in a window of its own, after the browser was closed", async ({
  appServer,
  browserName,
  channel,
}) => {
  test.skip(
    browserName !== "chromium",
    "Only Chromium opens an app's own window from a start argument.",
  );
  test.slow();
  // Playwright cannot install an app. This window has what an installed one has: no address bar,
  // the manifest's start address, and a browser that begins anew with the same profile.
  // The profile is not in the test's own folder: Windows allows a path 260 characters, and with the
  // names a browser gives the files a worker keeps, a path there has more.
  const profileFolder = mkdtempSync(join(tmpdir(), "offline-app-"));
  const openBrowser = (options: string[] = []) =>
    chromium.launchPersistentContext(profileFolder, {
      channel: channel ?? "chromium",
      args: options,
    });
  const visit = await openBrowser();
  try {
    await visit.addInitScript(
      ({ name, value }) => localStorage.setItem(name, value),
      firstVisitAnswered,
    );
    const page = await visit.newPage();
    await page.goto(appServer.appAddress);
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    await waitForWorker(page);
  } finally {
    await visit.close();
  }
  await appServer.stop();

  const appWindow = await openBrowser([`--app=${appServer.appAddress}`]);
  try {
    const findAppPage = () =>
      appWindow.pages().find((page) => page.url().startsWith(appServer.appAddress));
    await expect.poll(() => findAppPage() !== undefined).toBe(true);
    const page = findAppPage()!;
    await expect(page.getByRole("button", { name: "New diagram" }).first()).toBeVisible();
    expect(await page.evaluate(() => matchMedia("(display-mode: standalone)").matches)).toBe(true);
    await createEmptyDiagram(page, {
      listAddress: appServer.appAddress,
      diagramName: "In its own window",
    });
    await saveInBrowser(page);
  } finally {
    await appWindow.close();
    // Windows lets go of a closed browser's files a moment later.
    rmSync(profileFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
