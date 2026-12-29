// Take to your AI on a server, against the real binary (AI-10, AI-08.3): the whole way in the
// playground and in a live diagram, every golden answer for its database, what each level may do, and
// an answer about something that somebody else has deleted meanwhile.
import type { Page } from "@playwright/test";

import { faultyAnswers, goldenAnswers, readAnswerText } from "../e2e/answer-fixtures";
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { card, clickHeader } from "../e2e/canvas-behavior-pages";
import { applyChanges, changeReview, expectReview } from "../e2e/change-review-pages";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import {
  answerField,
  answerFinding,
  answerReviewTitle,
  answerUndoLabel,
  copyTaken,
  openTakeToAi,
  questionField,
  readClipboard,
  readTakenText,
  showChanges,
  showChangesOf,
  takeToAiDialog,
  takenTables,
} from "../e2e/take-to-ai-pages";
import { takeShopToAiAndBack } from "../e2e/take-to-ai-whole-browser";
import {
  applyReviewed,
  askAndPaste,
  lookAtReview,
  undoApplied,
  wishedTables,
} from "../e2e/take-to-ai-whole-steps";
import { grantLevel, shareShopWithMember } from "./access-steps";
import { openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import {
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  storedDiagram,
  storedDocument,
  storeOnlineShop,
} from "./diagram-steps";
import { makeGuest } from "./guest-steps";
import { openShopForAdmin } from "./live-steps";
import { recordRequests, unexpectedRequests } from "./playground-pages";
import { expect, test } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";
import { cleo, signUpInPage } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const shopTableTotal = 17;

async function storedTableNames(page: Page): Promise<string[]> {
  return (await storedDocument(page)).document.schema.tables.map(({ name }) => name);
}

/** The text can be copied, and there is nowhere to put an answer (AI-10.6). */
async function expectOnlyCopying(page: Page): Promise<void> {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openTakeToAi(page);
  const text = await readTakenText(page);
  expect(takenTables(text)).toHaveLength(shopTableTotal);
  await copyTaken(page).click();
  await expect(copyTaken(page)).toHaveText("Copied");
  expect(await readClipboard(page)).toBe(text);
  await expect(questionField(page)).toBeVisible();
  await expect(answerField(page)).toHaveCount(0);
  await expect(showChanges(page)).toHaveCount(0);
}

test("AI-10.1 AI-10.3 AI-10.4 AI-08.3 on /draw, signed out, a question goes out and its answer comes back, and the server is asked nothing", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  const requests = recordRequests(page);
  await takeShopToAiAndBack(page, playgroundDiagrams);
  expect(unexpectedRequests(requests, server.origin)).toEqual([]);
});

test("AI-10.1 AI-10.4 AI-07.3 AI-07.4 AI-08.3 in a live diagram the other person sees what was applied, and one's own undo takes it back for both", async ({
  page,
  request: teamOwner,
  browser,
  server,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await askAndPaste(page);
  const places = await lookAtReview(page);
  // Until Apply nobody else has anything of it.
  expect((await storedDiagram(page)).revision).toBe(1);
  await expectTablesInStatusBar(adminPage, shopTableTotal);

  await applyReviewed(page, places);
  for (const openPage of [page, adminPage]) {
    await expectTablesInStatusBar(openPage, shopTableTotal + 2);
  }
  await expect
    .poll(() => storedTableNames(page))
    .toEqual(expect.arrayContaining([...wishedTables]));
  const { schema, layout } = (await storedDocument(page)).document;
  for (const name of wishedTables) {
    const tableId = schema.tables.find((table) => table.name === name)?.id ?? "";
    expect(layout.tables[tableId], name).toMatchObject(places[name]);
  }

  // The other person goes on, and their change stays.
  await clickHeader(adminPage, "categories");
  await adminPage.keyboard.press("Delete");
  await expect(card(page, "categories")).toHaveCount(0);
  await undoApplied(page);
  for (const openPage of [page, adminPage]) {
    await expectTablesInStatusBar(openPage, shopTableTotal - 1);
  }
  await expect.poll(() => storedTableNames(page)).not.toContain(wishedTables[0]);
  expect(await storedTableNames(page)).not.toContain("categories");
  await adminPage.context().close();
});

test("AI-10.4 AI-07.4 on a server every golden answer is applied, stored and undone as one step", async ({
  page,
}) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShopFromServer(page);
  const readSchema = async () => (await storedDocument(page)).document.schema;
  const schemaBefore = await readSchema();
  const answers = goldenAnswers("postgresql");
  expect(answers.length).toBeGreaterThan(0);
  for (const { file, added, removed } of answers) {
    await test.step(file, async () => {
      await openTakeToAi(page);
      await showChangesOf(page, readAnswerText(file));
      await expectReview(page, answerReviewTitle);
      await applyChanges(page).click();
      await expect(changeReview(page)).toHaveCount(0);
      await expectTablesInStatusBar(
        page,
        shopTableTotal + (added?.table ?? 0) - (removed?.table ?? 0),
      );
      await expect.poll(readSchema).not.toEqual(schemaBefore);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(page.getByText(`Undone: ${answerUndoLabel}`).first()).toBeAttached();
      await expect.poll(readSchema).toEqual(schemaBefore);
    });
  }
});

test("AI-10.5 AI-10.6 on a server a faulty answer changes nothing", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await openTakeToAi(page);
  for (const { file } of faultyAnswers) {
    await test.step(file, async () => {
      await showChangesOf(page, readAnswerText(file));
      await expect(answerFinding(page)).not.toHaveText("");
      await expect(changeReview(page)).toHaveCount(0);
    });
  }
  await showChangesOf(page, readAnswerText("faulty/another-diagram.md"));
  await expect(answerFinding(page)).toHaveText("This answer belongs to another diagram.");
  expect((await storedDiagram(page)).revision).toBe(1);
});

test("AI-10.6 an answer about a table that somebody else has deleted meanwhile names it, and is not called another diagram's", async ({
  page,
  request: teamOwner,
  browser,
  server,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await openTakeToAi(page);
  await clickHeader(adminPage, "users");
  await adminPage.keyboard.press("Delete");
  await expectTablesInStatusBar(page, shopTableTotal - 1);
  // Its relationships name products too, which is still there.
  await showChangesOf(page, readAnswerText("changes/new-tables.postgresql.md"));
  await expect(answerFinding(page)).toHaveText(/^Change 3 cannot be made: .*users/);
  await expect(changeReview(page)).toHaveCount(0);

  await adminPage.keyboard.press("ControlOrMeta+z");
  await expectTablesInStatusBar(page, shopTableTotal);
  await showChanges(page).click();
  await expectReview(page, answerReviewTitle);
  await adminPage.context().close();
});

for (const level of ["view", "comment"] as const) {
  test(`AI-10.6 with ${level} the text can be copied, and the part for the answer comes and goes with the level`, async ({
    page,
    request: teamOwner,
  }) => {
    const memberId = await shareShopWithMember(page, teamOwner, level);
    await openOnlineShop(page);
    await expectOnlyCopying(page);

    await grantLevel(teamOwner, memberId, "edit");
    await expect(answerField(page)).toBeVisible();
    await expect(takeToAiDialog(page)).toBeVisible();
    await answerField(page).fill(readAnswerText("changes/rename.md"));
    await grantLevel(teamOwner, memberId, level);
    await expect(answerField(page)).toHaveCount(0);
    await expect(copyTaken(page)).toBeVisible();
    expect((await storedDiagram(page)).revision).toBe(1);
  });
}

test("AI-10.6 a guest who may view can copy, and has no part for the answer", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await openSignUpThroughApi(page.request, true);
  const guestPage = await openVisitorPage(browser, server.origin);
  await signUpInPage(guestPage, cleo);
  await makeGuest(page.request, guestPage, onlineShopId, "view");
  await openOnlineShop(guestPage);
  await expectOnlyCopying(guestPage);
  await guestPage.context().close();
});
