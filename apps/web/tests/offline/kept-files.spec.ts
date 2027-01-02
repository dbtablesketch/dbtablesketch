// What the service worker keeps (PG-18.3): the files of its build, all or none, and nothing else.
import { isWebKit } from "../e2e/browser-abilities";
import { createEmptyDiagram, saveInBrowser } from "../e2e/diagram-files";
import {
  expectStep,
  expectTablesInStatusBar,
  importButton,
  importDialog,
  pasteAndGoNext,
  showReview,
} from "../e2e/import-dialog-pages";
import { answerGithub, enterGithubAddress } from "../e2e/import-github-pages";
import { appBasePath, appVersions } from "./app-versions";
import { expect, test } from "./offline-app-test";
import {
  addressesOfBuild,
  cacheNameOf,
  cacheNames,
  pathsByCache,
  waitForWorker,
} from "./offline-app-steps";

const cacheName = cacheNameOf(appVersions.first);

test("PG-18.3 the worker keeps exactly the files of its build, and nothing of what somebody does", async ({
  appServer,
  page,
}) => {
  await page.goto(appServer.appAddress);
  await waitForWorker(page);
  const filesOfBuild = addressesOfBuild(appVersions.first.buildFolder, appServer.origin);
  expect(await pathsByCache(page)).toEqual({ [cacheName]: filesOfBuild });

  // From the next page on the worker sees every request, GitHub's too.
  await answerGithub(page, {
    "octocat/shop/HEAD/db/schema.rb": `ActiveRecord::Schema[8.1].define(version: 1) do
  create_table "gift_cards" do |t|
    t.string "code"
  end
end
`,
  });
  await createEmptyDiagram(page, { listAddress: appServer.appAddress, diagramName: "Shop" });
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expectStep(dialog, "Source");
  if (isWebKit(page)) {
    // There Playwright sees no request that goes through a worker, and GitHub itself would answer.
    await pasteAndGoNext(dialog, "CREATE TABLE gift_cards (code varchar(20));");
  } else {
    await enterGithubAddress(dialog, "https://github.com/octocat/shop");
  }
  await expectStep(dialog, "Options");
  await showReview(dialog);
  await importButton(dialog).click();
  await expect(dialog).toBeHidden();
  await expectTablesInStatusBar(page, 1);
  await saveInBrowser(page);
  await page.reload();
  await expectTablesInStatusBar(page, 1);

  expect(await pathsByCache(page)).toEqual({ [cacheName]: filesOfBuild });
});

test("PG-18.3 when one file cannot be had nothing is kept, and the next visit tries again", async ({
  appServer,
  page,
}) => {
  // Only the worker asks for this file, so the page itself is whole.
  const fileOfWorker = `${appBasePath}/licenses/pdf-fonts.txt`;
  appServer.failFile(/\/licenses\/pdf-fonts\.txt$/);
  await page.goto(appServer.appAddress);
  await expect.poll(() => appServer.requests).toContainEqual({ path: fileOfWorker, status: 503 });
  await expect.poll(() => cacheNames(page)).toEqual([]);
  await expect
    .poll(() =>
      page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
    )
    .toBe(0);

  appServer.failFile(null);
  await page.reload();
  await waitForWorker(page);
  expect(await pathsByCache(page)).toEqual({
    [cacheName]: addressesOfBuild(appVersions.first.buildFolder, appServer.origin),
  });
});
