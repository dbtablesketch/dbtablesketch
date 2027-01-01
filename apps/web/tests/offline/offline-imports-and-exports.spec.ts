// Importing and exporting for the first time in an app that was started without a network (PG-18.2),
// and what an import from GitHub says then (IM-16.5).
import type { Page } from "@playwright/test";

import { waitForCanvas } from "../e2e/canvas-diagrams";
import {
  blogId,
  createEmptyDiagram,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "../e2e/diagram-files";
import { linkHash } from "../e2e/diagram-links-pages";
import { pdfFormatLabel, readPdfBytes } from "../e2e/docs-pdf-pages";
import { downloadBytes, exportDialog, openExportWithFormat } from "../e2e/export-images-pages";
import {
  choosePastedText,
  expectStep,
  expectTablesInStatusBar,
  importDialog,
  importReading,
  nextButton,
} from "../e2e/import-dialog-pages";
import { enterGithubAddress, githubFilesHost } from "../e2e/import-github-pages";
import { expect, test } from "./offline-app-test";
import { offlineAppDiagrams } from "./offline-app-steps";
import { endVisitAndGoOffline, expectNothingAsked, openTabOffline } from "./offline-visit-steps";

const { listAddress, diagramAddress } = offlineAppDiagrams;

const githubUnreachable =
  "GitHub could not be reached. Check your network connection and try again.";
const githubFileAddress = "https://github.com/octocat/shop/blob/main/db/structure.sql";
const hostsOf = (addresses: string[]) => [
  ...new Set(addresses.map((address) => new URL(address).host)),
];

async function importText(page: Page, text: string): Promise<void> {
  await importReading(await choosePastedText(page, text));
}

test("PG-18.2 SQL and DBML are imported for the first time without a network", async ({
  appServer,
  context,
  page,
}) => {
  await page.goto(listAddress);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const offlinePage = await openTabOffline(context, listAddress);
  await createEmptyDiagram(offlinePage, { listAddress, diagramName: "Shop" });
  await importText(offlinePage, "CREATE TABLE gift_cards (id bigint PRIMARY KEY);");
  await expectTablesInStatusBar(offlinePage, 1);
  await importText(offlinePage, "Table vouchers {\n  id bigint [pk]\n}\n");
  await expectTablesInStatusBar(offlinePage, 2);
  expectNothingAsked(timeOffline);
});

test("PG-18.2 the first PNG, PDF, SQL and data dictionary are written without a network", async ({
  appServer,
  context,
  page,
}) => {
  test.slow();
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, offlineAppDiagrams);
  await saveInBrowser(page);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const offlinePage = await openTabOffline(context, diagramAddress(blogId));
  await waitForCanvas(offlinePage);
  const exportAs = async (formatLabel: string): Promise<Buffer> =>
    downloadBytes(offlinePage, await openExportWithFormat(offlinePage, formatLabel));

  const png = await exportAs("PNG");
  expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");

  const diagramPdf = await readPdfBytes(await exportAs("PDF"));
  expect(diagramPdf.pages).toHaveLength(1);
  expect(diagramPdf.pages[0]!.text).toContain("users");

  await expect(exportDialog(offlinePage)).toBeHidden();
  await offlinePage.keyboard.press("ControlOrMeta+e");
  const dialog = exportDialog(offlinePage);
  await dialog
    .getByRole("group", { name: "SQL", exact: true })
    .getByText("PostgreSQL", { exact: true })
    .click();
  const sql = (await downloadBytes(offlinePage, dialog)).toString("utf8");
  expect(sql).toContain("CREATE TABLE");

  const dictionary = await readPdfBytes(await exportAs(pdfFormatLabel));
  expect(dictionary.pages.map(({ text }) => text).join("\n")).toContain("posts");
  expectNothingAsked(timeOffline);
});

test("PG-18.2 IM-16.5 an import from GitHub says that it needs a network, and the dialog can be used on", async ({
  appServer,
  context,
  page,
}, testInfo) => {
  await page.goto(listAddress);
  const timeOffline = await endVisitAndGoOffline(page, appServer);
  // The test's server is not all of the network: GitHub has to be out of reach too.
  await context.setOffline(true);

  const offlinePage = await openTabOffline(context, listAddress);
  await createEmptyDiagram(offlinePage, { listAddress, diagramName: "Shop" });
  await offlinePage.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(offlinePage);
  await expectStep(dialog, "Source");
  for (const address of ["https://github.com/octocat/shop", githubFileAddress]) {
    await enterGithubAddress(dialog, address);
    await expect(dialog.locator("[data-import-problem]")).toHaveText(githubUnreachable);
    await expectStep(dialog, "Source");
    await expect(nextButton(dialog)).toBeEnabled();
  }
  await offlinePage.screenshot({ path: testInfo.outputPath("import-from-github-offline.png") });

  expect(timeOffline.askedOfSite()).toEqual([]);
  expect(hostsOf(timeOffline.askedElsewhere)).toEqual([githubFilesHost]);
});

test("PG-18.2 PG-04.5 a link to a schema on GitHub says that it needs a network, and the list stays", async ({
  appServer,
  context,
  page,
}, testInfo) => {
  await page.goto(listAddress);
  const timeOffline = await endVisitAndGoOffline(page, appServer);
  await context.setOffline(true);

  const offlinePage = await openTabOffline(
    context,
    `${listAddress}${linkHash("gh", githubFileAddress)}`,
  );
  await expect(offlinePage.locator("[data-link-problem]")).toHaveText(githubUnreachable);
  await offlinePage.screenshot({ path: testInfo.outputPath("github-link-offline.png") });
  await offlinePage
    .locator("[data-link-problem-dialog]")
    .getByRole("button", { name: "Close" })
    .first()
    .click();
  await expect(offlinePage.getByRole("button", { name: "New diagram" }).first()).toBeVisible();

  expect(timeOffline.askedOfSite()).toEqual([]);
  expect(hostsOf(timeOffline.askedElsewhere)).toEqual([githubFilesHost]);
});
