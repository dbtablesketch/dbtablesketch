// What nobody is told about who is here, and where nobody is shown (RT-02.6), against the real binary.
import type { Frame, Page } from "@playwright/test";

import { expectEmbed } from "../e2e/embed-pages";
import { putCursorBehind, showView } from "../e2e/code-mode-pages";
import { expectFrameMessage, openConnectWindow, signInTitle } from "../e2e/private-embed-pages";
import { expectSharedView } from "../e2e/shared-view-pages";
import { admin, member } from "./account-steps";
import {
  onlineShopId,
  openOnlineShop,
  pageInAnotherBrowser,
  renameDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import { tableLine } from "./live-code-steps";
import {
  avatars,
  isPresence,
  openForGuest,
  openForMemberAndAdmin,
  outlineOf,
  peopleHere,
  pointAt,
  recordLiveFrames,
  selectTable,
  wideScreen,
  type LiveFrame,
} from "./presence-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";
import { cleo } from "./team-steps";

test.use({ viewport: wideScreen });

/** Everything the page's browser keeps for the server's address, as one text. */
function readBrowserStorage(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const answerOf = <Answer>(request: IDBRequest<Answer>) =>
      new Promise<Answer>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const kept: unknown[] = [{ ...localStorage }, { ...sessionStorage }, document.cookie];
    for (const { name } of await indexedDB.databases()) {
      const database = await answerOf(indexedDB.open(name!));
      for (const storeName of database.objectStoreNames) {
        const store = database.transaction(storeName).objectStore(storeName);
        kept.push(storeName, await answerOf(store.getAll()));
      }
      database.close();
    }
    return JSON.stringify(kept);
  });
}

test("RT-02.6 a member and a guest are told no email and no team, and their browsers keep nobody", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.slow();
  const people = { page, request, browser, server };
  const memberFrames = recordLiveFrames(page);
  let guestFrames: LiveFrame[] = [];
  const { adminPage } = await openForMemberAndAdmin(people);
  const guestPage = await openForGuest(people, (preparedPage) => {
    guestFrames = recordLiveFrames(preparedPage);
  });
  await expect(avatars(page)).toHaveText(["AA", "CE"]);
  await expect(avatars(guestPage)).toHaveText(["BM", "AA"]);

  // Each kind of message: a pointer, a selection, a place in the code, a change and somebody leaving.
  await pointAt(adminPage, { x: 150, y: 120 });
  await selectTable(adminPage, "users");
  await expect(outlineOf(guestPage, "users")).toHaveCount(1);
  await showView(adminPage, "Split");
  await putCursorBehind(adminPage, await tableLine(adminPage, "orders"));
  await renameDiagram(adminPage, "Corner shop");
  for (const watchingPage of [page, guestPage]) {
    await expect(watchingPage.getByTestId("editor-title")).toHaveText("Corner shop");
  }
  const keptByMember = await readBrowserStorage(page);
  const keptByGuest = await readBrowserStorage(guestPage);
  await adminPage.context().close();
  await expect(avatars(page)).toHaveText(["CE"]);
  await expect(avatars(guestPage)).toHaveText(["BM"]);

  for (const frames of [memberFrames, guestFrames]) {
    const told = frames.filter(({ isSent }) => !isSent);
    expect(told.some(isPresence)).toBe(true);
    const text = told.map((frame) => frame.text).join("\n");
    expect(text).toContain(admin.name);
    expect(text).toContain('"code_selection":{');
    expect(text).toContain('"type":"batch"');
    for (const secret of [admin.email, member.email, cleo.email, "Shop team"]) {
      expect(text.includes(secret), `${secret} was told`).toBe(false);
    }
  }
  for (const name of [admin.name, cleo.name]) {
    expect(keptByMember.includes(name), `the member's browser keeps ${name}`).toBe(false);
  }
  for (const name of [admin.name, member.name]) {
    expect(keptByGuest.includes(name), `the guest's browser keeps ${name}`).toBe(false);
  }
});

/** The page has joined nothing and shows nobody. */
async function expectNobodyShown(frame: Page | Frame, frames: readonly LiveFrame[]) {
  await expect(frame.getByRole("group", { name: "People here" })).toHaveCount(0);
  await expect(frame.locator("[data-other-pointer], [data-other-selection]")).toHaveCount(0);
  expect(frames).toEqual([]);
}

test("RT-02.6 the shared view and both embeds show nobody, and nobody there is shown", async ({
  page,
  browser,
  server,
}) => {
  test.slow();
  await storeOnlineShop(page);
  const editorFrames = recordLiveFrames(page);
  await openOnlineShop(page);
  await selectTable(page, "users");
  const shareId = await shareOnlineShop(page.request);
  const visitorPage = await openVisitorPage(browser, server.origin);
  const ownerPage = await pageInAnotherBrowser(browser, server.origin);
  const ownerFrames = recordLiveFrames(ownerPage);
  const visitorFrames = recordLiveFrames(visitorPage);
  // Whoever looks at each of them stays there until the end.
  const embedPage = await ownerPage.context().newPage();
  const embedFrames = recordLiveFrames(embedPage);
  const visitorEmbedPage = await visitorPage.context().newPage();
  const visitorEmbedFrames = recordLiveFrames(visitorEmbedPage);
  const privateEmbedPage = await ownerPage.context().newPage();
  const privateEmbedFrames = recordLiveFrames(privateEmbedPage);

  for (const sharedPage of [visitorPage, ownerPage]) {
    await sharedPage.goto(`/s/${shareId}`);
    await expectSharedView(sharedPage, "Online shop");
  }
  for (const framePage of [visitorEmbedPage, embedPage]) {
    await framePage.goto(`/embed/${shareId}`);
    await expectEmbed(framePage.mainFrame(), "Online shop");
  }
  await privateEmbedPage.goto(`/embed/d/${onlineShopId}`);
  const privateFrame = privateEmbedPage.mainFrame();
  await expectFrameMessage(privateFrame, signInTitle);
  await openConnectWindow(privateEmbedPage, privateFrame);
  await expectEmbed(privateFrame, "Online shop");

  await pointAt(page, { x: 150, y: 120 });
  // Longer than somebody who came, or a place, takes to be told.
  await page.waitForTimeout(1500);
  await expectNobodyShown(visitorPage, visitorFrames);
  await expectNobodyShown(ownerPage, ownerFrames);
  await expectNobodyShown(visitorEmbedPage, visitorEmbedFrames);
  await expectNobodyShown(embedPage, embedFrames);
  await expectNobodyShown(privateEmbedPage, privateEmbedFrames);
  await expect(peopleHere(page)).toHaveCount(0);
  expect(editorFrames.length).toBeGreaterThan(0);
  expect(editorFrames.filter(isPresence)).toEqual([]);
});
