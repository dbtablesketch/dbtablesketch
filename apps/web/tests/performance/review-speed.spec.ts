// A review of many changes on a large diagram keeps the page moving (PR-03.7, PF-03.2), on the server
// build against the real binary: a proposal that touches 200 of 2,000 tables is opened from the panel
// twice, then somebody else changes the diagram ten times a second while its review follows. The
// limits are those of `live` in performance-budgets.json, and all of it may be measured once more.
import { readFileSync } from "node:fs";

import type { Operation as ProposedOperation } from "@dbtablesketch/core-protocol";
import type { Browser, Page } from "@playwright/test";

import { changeReview, closeReview, reviewCounts } from "../e2e/change-review-pages";
import { admin } from "../server/account-steps";
import { makeTeamTokenThroughApi } from "../server/api-token-steps";
import {
  openProposal,
  openProposalsTab,
  reviewOpenedProposal,
  sendProposal,
} from "../server/proposal-steps";
import { expect, test } from "../server/server-fixture";
import {
  type FrameReport,
  installFrameRecorder,
  isSavingTraces,
  longestTaskWorkOf,
  measureRefresh,
  savedTraceCategories,
  type TraceEvent,
} from "./canvas-speed-pages";
import { traceCollections, withMachineSpeed } from "./garbage-collections";
import {
  budget,
  describeReport,
  makeChanges,
  type OpenDiagram,
  openLargeDiagram,
  openWithoutApp,
  recordWhile,
  sendChanges,
} from "./live-speed-pages";

const touchedCount = 200;
const proposalTitle = "Rename the last columns";
/** Long enough for the review's canvas, its list and its minimap to be drawn. */
const settleMilliseconds = 1000;
const followedMilliseconds = 5000;
const changeCount = 8 * budget.changesPerSecond;

type ReviewReports = {
  first: FrameReport;
  second: FrameReport;
  following: FrameReport;
  collections: string[];
};

/** Bea has the diagram open, with the head of a program's proposal in the panel. */
async function openLargeProposal(
  pages: Parameters<typeof openLargeDiagram>[0],
  origin: string,
): Promise<OpenDiagram> {
  const diagram = await openLargeDiagram(pages, origin, budget.manyTablesCount);
  const { id, teamId, tables, adaPage } = diagram;
  const token = await makeTeamTokenThroughApi(
    pages.request,
    teamId,
    "Schema script",
    admin.password,
    "read_write",
  );
  const operations = tables
    .filter((_, tableNumber) => tableNumber % (tables.length / touchedCount) === 0)
    .map((table): ProposedOperation => ({
      op: "column.update",
      id: table.columns.at(-1)!.id,
      set: { name: "reviewed" },
    }));
  await sendProposal(origin, token, proposalTitle, operations, id);
  await openProposalsTab(pages.page);
  await openProposal(pages.page, proposalTitle);
  await openWithoutApp(adaPage);
  // What opening the diagram and the panel set off ends before.
  await pages.page.waitForTimeout(3000);
  await measureRefresh(pages.page);
  return diagram;
}

function recordOpening(page: Page): Promise<FrameReport> {
  return recordWhile(page, async () => {
    await reviewOpenedProposal(page, proposalTitle);
    await page.waitForTimeout(settleMilliseconds);
  });
}

async function closeAndWait(page: Page): Promise<void> {
  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await page.waitForTimeout(settleMilliseconds);
}

/** Somebody else's changes, ten a second, while the review is open. */
async function recordFollowing(
  page: Page,
  { id, tables, adaPage }: OpenDiagram,
  firstNumber: number,
): Promise<FrameReport> {
  const appVersion = await openWithoutApp(adaPage);
  let isSending = true;
  const changes = makeChanges(tables, changeCount, firstNumber);
  const sending = sendChanges(adaPage, id, appVersion, changes, firstNumber).finally(() => {
    isSending = false;
  });
  await page.waitForTimeout(1500);
  const report = await recordWhile(page, () => page.waitForTimeout(followedMilliseconds));
  expect(isSending, "changes came in until the end").toBe(true);
  await sending;
  return report;
}

test(`PR-03.7 a proposal that touches ${touchedCount} of ${budget.manyTablesCount} tables opens, and follows ${budget.changesPerSecond} changes a second, without a main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
  request,
  browser,
  server,
}, testInfo) => {
  test.setTimeout(300_000);
  await page.addInitScript(installFrameRecorder);
  await withMachineSpeed(browser, "a review of many changes", async () => {
    const diagram = await openLargeProposal({ page, request, browser }, server.origin);
    const attempts: ReviewReports[] = [];
    const isWithinBudget = ({ first, second, following }: ReviewReports) =>
      [first, second, following].every(
        ({ longestTaskMilliseconds }) => longestTaskMilliseconds <= budget.longestTaskMilliseconds,
      );
    const describeAttempt = ({ first, second, following, collections }: ReviewReports) =>
      [
        describeReport("Opening a review, the first time", first),
        describeReport("Opening a review, the second time", second),
        describeReport("An open review with changes", following),
        ...collections.map((line) => `  ${line}`),
      ].join("\n");
    while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
      const collectionTrace = await traceCollections(page);
      const first = await recordOpening(page);
      await expect(reviewCounts(page)).toContainText(`${touchedCount} changed`);
      await closeAndWait(page);
      const second = await recordOpening(page);
      const following = await recordFollowing(page, diagram, 1 + attempts.length * changeCount);
      const collections = await collectionTrace.stop(
        [first, second, following].flatMap(({ longTaskSpans }) => longTaskSpans),
      );
      await closeAndWait(page);
      attempts.push({ first, second, following, collections });
      console.log(describeAttempt(attempts.at(-1)!));
    }
    await testInfo.attach("review-of-many-changes", {
      body: JSON.stringify(attempts, null, 2),
      contentType: "application/json",
    });
    const last = attempts.at(-1)!;
    expect(isWithinBudget(last), describeAttempt(last)).toBe(true);
    await diagram.adaPage.context().close();
  });
});

/** Saves a browser trace of what happens, and logs what its longest tasks are made of. */
async function traceWhile(
  { page, browser, path }: { page: Page; browser: Browser; path: string },
  what: string,
  doSomething: () => Promise<unknown>,
): Promise<void> {
  await browser.startTracing(page, { categories: savedTraceCategories, path });
  await doSomething();
  await browser.stopTracing();
  const { traceEvents } = JSON.parse(readFileSync(path, "utf8")) as { traceEvents: TraceEvent[] };
  console.log(`${what}, traced:\n  ${longestTaskWorkOf(traceEvents).join("\n  ")}`);
}

// Fails nothing: a trace slows the page, so it is made apart, and is kept with the job's results.
test("what the longest tasks of a review of many changes do, for the log", async ({
  page,
  request,
  browser,
  server,
}, testInfo) => {
  test.skip(!isSavingTraces, "traces are made in CI, or with CANVAS_TRACE=1");
  test.setTimeout(300_000);
  await page.addInitScript(installFrameRecorder);
  const diagram = await openLargeProposal({ page, request, browser }, server.origin);
  const traced = (name: string) => ({ page, browser, path: testInfo.outputPath(`${name}.json`) });
  await traceWhile(traced("review-opening"), "Opening a review", () => recordOpening(page));
  await traceWhile(traced("review-following"), "An open review with changes", () =>
    recordFollowing(page, diagram, 1),
  );
  await diagram.adaPage.context().close();
});
