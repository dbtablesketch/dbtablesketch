// A tab that still runs the old version after another one changed to the new (PG-18.5): it has its own
// code for as long as it is open, and the files of that version go afterwards.
import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "../e2e/diagram-files";
import { readPdfBytes, recordRequests } from "../e2e/docs-pdf-pages";
import { downloadBytes, openExportWithFormat } from "../e2e/export-images-pages";
import { appVersions } from "./app-versions";
import { expect, test } from "./offline-app-test";
import {
  addressesOfBuild,
  cacheNameOf,
  cacheNames,
  expectNewVersionOffered,
  offlineAppDiagrams,
  openWithWorker,
  reloadToSecondVersion,
  versionRunBy,
} from "./offline-app-steps";

test("PG-18.5 an old tab writes its first PDF with its own version's code, whose files go later", async ({
  appServer,
  context,
  page: oldTab,
}) => {
  await withoutFileSystemAccess(oldTab);
  await openWithWorker(oldTab);
  await openBlogFromTheList(oldTab, offlineAppDiagrams);
  await saveInBrowser(oldTab);
  await expect(oldTab.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");

  appServer.switchTo(appVersions.second.buildFolder);
  const newTab = await context.newPage();
  await newTab.goto(offlineAppDiagrams.listAddress);
  await expectNewVersionOffered(newTab);
  await reloadToSecondVersion(newTab);
  // By now the page has told the new worker that it is idle, which is when old files may go.
  await expect(newTab.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  expect(await versionRunBy(oldTab)).toBe("first");

  const requests = recordRequests(oldTab);
  const answeredBefore = appServer.requests.length;
  const dialog = await openExportWithFormat(oldTab, "PDF");
  const pdf = await readPdfBytes(await downloadBytes(oldTab, dialog));
  expect(pdf.pages).toHaveLength(1);
  const writers = requests.filter((address) => address.includes("diagram-pdf-worker"));
  expect(writers.length).toBeGreaterThan(0);
  const filesOf = ({ buildFolder }: { buildFolder: string }) =>
    addressesOfBuild(buildFolder, appServer.origin);
  const [firstFiles, secondFiles] = [filesOf(appVersions.first), filesOf(appVersions.second)];
  for (const writer of writers) {
    expect(firstFiles).toContain(writer);
    expect(secondFiles).not.toContain(writer);
  }
  // The site has that file no more: it came from the old version's cache.
  const askedOfSite = appServer.requests.slice(answeredBefore).map(({ path }) => path);
  expect(askedOfSite.filter((path) => path.includes("diagram-pdf-worker"))).toEqual([]);
  const bothCaches = [cacheNameOf(appVersions.first), cacheNameOf(appVersions.second)];
  expect(await cacheNames(newTab)).toEqual(bothCaches);

  await oldTab.close();
  await newTab.reload();
  await expect(newTab.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  await newTab.reload();
  await expect.poll(() => cacheNames(newTab)).toEqual([cacheNameOf(appVersions.second)]);
  expect(await versionRunBy(newTab)).toBe("second");
});
