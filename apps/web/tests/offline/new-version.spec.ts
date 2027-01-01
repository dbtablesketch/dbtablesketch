// A new version of the app (PG-18.4): it is loaded in the background and offered, and only a click on
// Reload changes the page. What is not saved is offered again afterwards.
import {
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "../e2e/diagram-files";
import { autosaveOffStorageState } from "../e2e/first-visit-answered";
import { appBasePath, appVersions } from "./app-versions";
import { expect, test } from "./offline-app-test";
import {
  cacheNameOf,
  cacheNames,
  expectNewVersionOffered,
  newVersionMessage,
  offlineAppDiagrams,
  openWithWorker,
  reloadToSecondVersion,
  versionRunBy,
} from "./offline-app-steps";
import { noAnswerStatus } from "./versioned-app-server";

test("PG-18.4 a new version is offered on every page, and only Reload changes to it", async ({
  appServer,
  context,
  page,
}) => {
  await openWithWorker(page);
  appServer.switchTo(appVersions.second.buildFolder);
  await page.reload();
  await expectNewVersionOffered(page);
  expect(await versionRunBy(page)).toBe("first");
  // It takes no focus.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

  // A tab that opens now has the old version too, and the version waits for it already.
  const otherPage = await context.newPage();
  await otherPage.goto(`${appBasePath}/tools/sql-formatter`);
  await expectNewVersionOffered(otherPage);
  expect(await versionRunBy(otherPage)).toBe("first");

  await reloadToSecondVersion(page);
  await expect(newVersionMessage(otherPage)).toHaveCount(0);
  expect(await versionRunBy(otherPage)).toBe("first");
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  await expect(newVersionMessage(page)).toHaveCount(0);

  await otherPage.reload();
  expect(await versionRunBy(otherPage)).toBe("second");
});

test("PG-18.4 a message that was closed does not come back in this tab", async ({
  appServer,
  page,
}) => {
  await openWithWorker(page);
  appServer.switchTo(appVersions.second.buildFolder);
  await page.reload();
  await expectNewVersionOffered(page);
  await newVersionMessage(page).getByRole("button", { name: "Close toast" }).click();
  await expect(newVersionMessage(page)).toHaveCount(0);
  await page.getByRole("button", { name: "New diagram" }).first().click();
  await expect(page.getByRole("dialog", { name: "New diagram" })).toBeVisible();
  await expect(newVersionMessage(page)).toHaveCount(0);
  expect(await versionRunBy(page)).toBe("first");
});

test.describe("with changes that are not saved", () => {
  test.use({
    storageState: async ({ appServer }, use) => {
      await use(autosaveOffStorageState(appServer.origin));
    },
  });

  test("PG-18.4 Reload asks nothing, and the new version offers the changes again", async ({
    appServer,
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openWithWorker(page);
    await openBlogFromTheList(page, offlineAppDiagrams);
    await saveInBrowser(page);
    appServer.switchTo(appVersions.second.buildFolder);
    await page.reload();
    await expectNewVersionOffered(page);

    // Nothing comes over a presentation.
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await expect(newVersionMessage(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(newVersionMessage(page)).toBeVisible();

    const questions: string[] = [];
    page.on("dialog", (dialog) => {
      questions.push(dialog.type());
      void dialog.accept();
    });
    await renameDiagram(page, "Company blog");
    await reloadToSecondVersion(page);
    expect(questions).toEqual([]);

    await page.getByRole("button", { name: "Restore changes" }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  });
});

test("PG-18.4 a window that is shown again looks at most once an hour", async ({
  appServer,
  page,
}) => {
  const lookedForVersionKey = "dbtablesketch.looked-for-new-version";
  // Only the app's own looks are counted: the browser looks by itself for a page that opens.
  await page.addInitScript(() => {
    const look = ServiceWorkerRegistration.prototype.update;
    const counter = globalThis as { lookCount?: number };
    counter.lookCount = 0;
    ServiceWorkerRegistration.prototype.update = function () {
      counter.lookCount = (counter.lookCount ?? 0) + 1;
      return look.call(this);
    };
  });
  const showAgain = () =>
    page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const lookedAt = () =>
    page.evaluate((key) => Number(localStorage.getItem(key)), lookedForVersionKey);
  const setLookedAt = (minutesAgo: number) =>
    page.evaluate(
      ({ key, milliseconds }) => localStorage.setItem(key, String(Date.now() - milliseconds)),
      { key: lookedForVersionKey, milliseconds: minutesAgo * 60_000 },
    );
  const lookCount = () => page.evaluate(() => (globalThis as { lookCount?: number }).lookCount);

  await openWithWorker(page);
  await page.evaluate((key) => localStorage.removeItem(key), lookedForVersionKey);
  await page.reload();
  await expect.poll(lookedAt).toBeGreaterThan(0);

  await setLookedAt(55);
  await showAgain();
  expect(await lookCount()).toBe(0);
  appServer.switchTo(appVersions.second.buildFolder);
  await setLookedAt(61);
  await showAgain();
  await expectNewVersionOffered(page);
  await showAgain();
  expect(await lookCount()).toBe(1);
  expect(Date.now() - (await lookedAt())).toBeLessThan(60_000);
});

for (const { failureName, failure, status } of [
  { failureName: "answers 404", failure: 404, status: 404 },
  {
    failureName: "breaks off",
    failure: "broken connection",
    status: noAnswerStatus,
  },
] as const) {
  test(`PG-18.4 when one file ${failureName} the old version stays whole, and the next look has the new one`, async ({
    appServer,
    page,
  }) => {
    await openWithWorker(page);
    // Only the worker asks for this file.
    appServer.failFile(/\/licenses\/pdf-fonts\.txt$/, failure);
    appServer.switchTo(appVersions.second.buildFolder);
    await page.reload();
    await expect
      .poll(() => appServer.requests, { timeout: 20_000 })
      .toContainEqual({ path: `${appBasePath}/licenses/pdf-fonts.txt`, status });
    await expect.poll(() => cacheNames(page)).toEqual([cacheNameOf(appVersions.first)]);
    await expect(newVersionMessage(page)).toHaveCount(0);

    await appServer.stop();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    expect(await versionRunBy(page)).toBe("first");

    appServer.failFile(null);
    await appServer.start(appVersions.second.buildFolder);
    await page.reload();
    await expectNewVersionOffered(page);
  });
}

test("PG-18.3 a new version deletes the old one's cache and no other page's", async ({
  appServer,
  page,
}) => {
  await openWithWorker(page);
  const otherCacheNames = [
    "next-dbtablesketch-app-files /dbtablesketch/next/app/ v1.0.0",
    "someone-else",
  ];
  await page.evaluate(async (names) => {
    for (const name of names) {
      await (await caches.open(name)).put("/theirs", new Response("theirs"));
    }
  }, otherCacheNames);
  appServer.switchTo(appVersions.second.buildFolder);
  await page.reload();
  await expectNewVersionOffered(page);
  await reloadToSecondVersion(page);
  await expect
    .poll(() => cacheNames(page), { timeout: 20_000 })
    .toEqual([cacheNameOf(appVersions.second), ...otherCacheNames].sort());
  const keptTexts = await page.evaluate(
    (names) =>
      Promise.all(
        names.map(async (cacheName) => (await caches.match("/theirs", { cacheName }))?.text()),
      ),
    otherCacheNames,
  );
  expect(keptTexts).toEqual(["theirs", "theirs"]);
});
