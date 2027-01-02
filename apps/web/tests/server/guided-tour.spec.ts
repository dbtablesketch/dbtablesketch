// The guided tour on a server (NV-10.2, NV-10.3): for people who are signed in, on an example in the page's
// memory, so nothing is written on the server or kept in the browser, and the server is asked for none of
// its diagrams.
import { recordRequests } from "../e2e/command-palette-docs-pages";
import { withoutFileSystemAccess } from "../e2e/diagram-files";
import {
  expectTourPage,
  readEverythingStored,
  tourEnd,
  waitForLateWrites,
  walkToTheEnd,
  workInTheTour,
} from "../e2e/guided-tour-pages";
import { chooseMenuItem } from "../e2e/saving-editor-pages";
import { openSnapshotDialog, snapshotLinkField } from "../e2e/snapshot-link-pages";
import { templateCards } from "../e2e/start-page-pages";
import { setUpThroughApi } from "./account-steps";
import { onlineShopId, openOnlineShopFromServer, storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test("NV-10.3 a tour writes nothing on the server and nothing in the browser", async ({ page }) => {
  // Every step of the tour is taken, which takes a Mac of the CI about 30 seconds.
  test.setTimeout(90_000);
  await setUpThroughApi(page.request);
  await withoutFileSystemAccess(page);
  await page.goto("/");
  await expect(templateCards(page)).toHaveCount(5);
  const before = await readEverythingStored(page);
  // The start page asks for diagrams, so it is left before the requests are counted.
  await page.goto("about:blank");
  const requests = recordRequests(page.context());

  await page.goto("/tour");
  await expectTourPage(page);
  await workInTheTour(page);
  await walkToTheEnd(page, async () => {
    expect(await readEverythingStored(page)).toBe(before);
  });
  await tourEnd(page).getByRole("button", { name: "Close" }).click();
  await openSnapshotDialog(page);
  await expect(snapshotLinkField(page)).toHaveValue(/#/);
  await page.keyboard.press("Escape");
  await waitForLateWrites(page);
  await page.reload();
  await expectTourPage(page);

  expect(await readEverythingStored(page)).toBe(before);
  const written = requests.filter((request) => !["GET", "HEAD"].includes(request.method()));
  expect(written.map((request) => `${request.method()} ${request.url()}`)).toEqual([]);
  const ofDiagrams = requests.filter((request) => request.url().includes("/api/diagrams"));
  expect(ofDiagrams.map((request) => request.url())).toEqual([]);
  const stored = await page.request.get("/api/diagrams");
  expect(await stored.json()).toEqual([]);
});

test("NV-10.2 Help > Take the tour opens it in a new tab, and the diagram on the server stays as it was", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const documentBefore = await storedDocument(page, onlineShopId);
  const address = page.url();

  const opening = page.context().waitForEvent("page");
  await chooseMenuItem(page, "Help", /^Take the tour/);
  const tourPage = await opening;
  await expect(tourPage).toHaveURL(/\/tour$/);
  await expectTourPage(tourPage);

  expect(page.url()).toBe(address);
  expect(await storedDocument(page, onlineShopId)).toEqual(documentBefore);
});

test("NV-10.3 somebody who is not signed in comes to the sign-in page first", async ({
  page,
  request,
}) => {
  // The admin's cookie is the `request` fixture's own, so the page stays signed out.
  await setUpThroughApi(request);
  await page.goto("/tour");
  await expect(page).toHaveURL(/\/login\?next=%2Ftour$/);
});
