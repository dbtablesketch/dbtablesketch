// Diagrams in an app that was started without a network (PG-18.2): a saved one at its own address, a
// new one, its versions, and the docs in the command palette. The same work with the network gone
// after the start is in tests/e2e/offline-feature-tour.spec.ts.
import type { Page } from "@playwright/test";

import {
  card,
  centerOf,
  clickHeader,
  columnRowOnCanvas,
  dragFromColumn,
} from "../e2e/canvas-behavior-pages";
import { waitForCanvas } from "../e2e/canvas-diagrams";
import { docsOptions } from "../e2e/command-palette-docs-pages";
import {
  blogFileText,
  blogId,
  createEmptyDiagram,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "../e2e/diagram-files";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import { searchInPalette } from "../e2e/switch-diagram-pages";
import { compareCounts, compareWithCurrent, exitCompare } from "../e2e/version-compare-pages";
import { openHistoryTab, tagVersion, versionRow } from "../e2e/version-pages";
import { expect, test } from "./offline-app-test";
import { offlineAppDiagrams } from "./offline-app-steps";
import { endVisitAndGoOffline, expectNothingAsked, openTabOffline } from "./offline-visit-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

type BlogTable = { id: string; columns: { id: string; name: string }[] };
const [users, posts] = (JSON.parse(blogFileText) as { schema: { tables: BlogTable[] } }).schema
  .tables as [BlogTable, BlogTable];
const columnOf = (table: BlogTable, columnName: string) =>
  table.columns.find(({ name }) => name === columnName)!.id;

const blogAddress = offlineAppDiagrams.diagramAddress(blogId);
const drawnLines = (page: Page) => page.locator("[data-relationship-edge]");
const addTable = (page: Page) =>
  page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
const savedDiagrams = (page: Page) => page.getByRole("list", { name: "Your diagrams" });

/** A visit in which the blog is saved in this browser. */
async function saveBlogOnline(page: Page): Promise<void> {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, offlineAppDiagrams);
  await saveInBrowser(page);
}

test("PG-18.2 a saved diagram opens at its address without a network, and a table and a line are saved", async ({
  appServer,
  context,
  page,
}) => {
  test.slow();
  await saveBlogOnline(page);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const offlinePage = await openTabOffline(context, blogAddress);
  await expect(offlinePage.getByTestId("editor-title")).toHaveText("Blog");
  await expectTablesInStatusBar(offlinePage, 2);
  await waitForCanvas(offlinePage);
  const linesBefore = await drawnLines(offlinePage).count();
  // The line first: a new table could cover the two it joins.
  await dragFromColumn(
    offlinePage,
    users.id,
    columnOf(users, "email"),
    await centerOf(columnRowOnCanvas(offlinePage, posts.id, columnOf(posts, "id"))),
  );
  await expect(drawnLines(offlinePage)).toHaveCount(linesBefore + 1);
  await addTable(offlinePage);
  await expectTablesInStatusBar(offlinePage, 3);
  await saveInBrowser(offlinePage);

  await offlinePage.reload();
  await expectTablesInStatusBar(offlinePage, 3);
  await expect(drawnLines(offlinePage)).toHaveCount(linesBefore + 1);

  // Another start, this time at the list.
  await offlinePage.close();
  const nextPage = await openTabOffline(context, offlineAppDiagrams.listAddress);
  await savedDiagrams(nextPage).getByRole("link", { name: "Blog" }).click();
  await expect(nextPage.getByTestId("editor-title")).toHaveText("Blog");
  await expectTablesInStatusBar(nextPage, 3);
  expectNothingAsked(timeOffline);
});

test("PG-18.2 a diagram is created, edited and saved without a network, and opens from the list", async ({
  appServer,
  context,
  page,
}) => {
  await page.goto(offlineAppDiagrams.listAddress);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const { listAddress } = offlineAppDiagrams;
  const offlinePage = await openTabOffline(context, listAddress);
  await createEmptyDiagram(offlinePage, { listAddress, diagramName: "Made offline" });
  await addTable(offlinePage);
  await expectTablesInStatusBar(offlinePage, 1);
  await saveInBrowser(offlinePage);
  await offlinePage.close();

  const nextPage = await openTabOffline(context, listAddress);
  await savedDiagrams(nextPage).getByRole("link", { name: "Made offline" }).click();
  await expect(nextPage.getByTestId("editor-title")).toHaveText("Made offline");
  await expectTablesInStatusBar(nextPage, 1);
  expectNothingAsked(timeOffline);
});

test("PG-18.2 a version is tagged, compared and still there after another start without a network", async ({
  appServer,
  context,
  page,
}) => {
  test.slow();
  await saveBlogOnline(page);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const offlinePage = await openTabOffline(context, blogAddress);
  await offlinePage.emulateMedia({ reducedMotion: "reduce" });
  await waitForCanvas(offlinePage);
  await tagVersion(offlinePage, "First draft");
  await openHistoryTab(offlinePage);
  await clickHeader(offlinePage, posts.id);
  await offlinePage.keyboard.press("Delete");
  await expect(card(offlinePage, posts.id)).toHaveCount(0);
  await compareWithCurrent(offlinePage, "First draft");
  // The table and its line.
  await expect(compareCounts(offlinePage)).toHaveText("0 added, 0 changed, 2 removed");
  await exitCompare(offlinePage).click();
  await saveInBrowser(offlinePage);
  await offlinePage.close();

  const nextPage = await openTabOffline(context, blogAddress);
  await expectTablesInStatusBar(nextPage, 1);
  await openHistoryTab(nextPage);
  await expect(versionRow(nextPage, "First draft")).toBeVisible();
  expectNothingAsked(timeOffline);
});

test("PG-18.2 the command palette finds a page of the docs for the first time without a network", async ({
  appServer,
  context,
  page,
}) => {
  await saveBlogOnline(page);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const offlinePage = await openTabOffline(context, blogAddress);
  await waitForCanvas(offlinePage);
  await searchInPalette(offlinePage, "foreign key");
  await expect(docsOptions(offlinePage).first()).toContainText("Relationships");
  expectNothingAsked(timeOffline);
});
