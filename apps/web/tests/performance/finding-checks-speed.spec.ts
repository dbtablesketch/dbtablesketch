// Thirty findings of a review on a large diagram are checked again while somebody else changes it (AI-04.5),
// and the page stays quick, on the server build against the real binary with a provider inside the test. The
// limits are those of `live` in performance-budgets.json, and all of it may be measured once more.
import {
  askAssistant,
  assistantPanel,
  findingTitle,
  lastAnswer,
  openAgreedAssistant,
  reportFindings,
  setAssistant,
} from "../server/assistant-steps";
import { startFakeAssistantProvider, type ModelTurn } from "../server/fake-assistant-provider";
import { expect, test } from "../server/server-fixture";
import { type FrameReport, installFrameRecorder, measureRefresh } from "./canvas-speed-pages";
import {
  budget,
  describeReport,
  makeChanges,
  openLargeDiagram,
  openWithoutApp,
  recordWhile,
  sendChanges,
} from "./live-speed-pages";

const findingCount = 30;
const followedMilliseconds = 8000;
const changeCount = 12 * budget.changesPerSecond;

test(`AI-04.5 ${findingCount} findings on ${budget.manyTablesCount} tables follow ${budget.changesPerSecond} changes a second without a main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
  request,
  browser,
  server,
}, testInfo) => {
  test.setTimeout(300_000);
  await page.addInitScript(installFrameRecorder);
  const { id, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.manyTablesCount,
  );
  const reviewedTables = tables.slice(0, findingCount);
  const findings = reviewedTables.map((table, number) => ({
    title: `Finding ${number}`,
    reason: "The name says too little.",
    tables: [table.name],
    change: {
      version: 1,
      ops: [{ op: "column.update", id: table.columns.at(-1)!.id, set: { name: "reviewed" } }],
    },
  }));
  const turns: ModelTurn[] = [reportFindings(findings), { text: "That is all." }];
  const provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  try {
    await setAssistant(request, provider);
    await page.reload();
    await openAgreedAssistant(page);
    await askAssistant(page, "Review this schema.");
    await expect(lastAnswer(page)).toContainText("That is all.", { timeout: 60_000 });
    const openCards = assistantPanel(page).locator('[data-finding-state="open"]');
    await expect(openCards).toHaveCount(findingCount, { timeout: 60_000 });
    // One of them lists its changes, which follow the diagram too.
    await findingTitle(page, "Finding 0").click();
    await expect(assistantPanel(page).locator("[data-finding-changes]")).toBeVisible();
    const appVersion = await openWithoutApp(adaPage);
    await page.waitForTimeout(3000);
    await measureRefresh(page);

    const reports: FrameReport[] = [];
    const isWithinBudget = (report: FrameReport) =>
      report.longestTaskMilliseconds <= budget.longestTaskMilliseconds;
    while (reports.length < budget.attempts && !reports.some(isWithinBudget)) {
      const firstNumber = 1 + reports.length * changeCount;
      const changes = makeChanges(tables, changeCount, firstNumber);
      let isSending = true;
      const sending = sendChanges(adaPage, id, appVersion, changes, firstNumber).finally(() => {
        isSending = false;
      });
      await page.waitForTimeout(1500);
      reports.push(await recordWhile(page, () => page.waitForTimeout(followedMilliseconds)));
      expect(isSending, "changes came in until the end").toBe(true);
      await sending;
      console.log(describeReport(`${findingCount} findings with changes`, reports.at(-1)!));
    }

    // How long a round takes: from a change that a finding asks for until its card is done.
    const last = reviewedTables.at(-1)!;
    const startedAt = Date.now();
    const doneNumber = 1 + budget.attempts * changeCount;
    const done = { op: "column.update", id: last.columns.at(-1)!.id, set: { name: "reviewed" } };
    await sendChanges(adaPage, id, appVersion, [done], doneNumber);
    await expect(assistantPanel(page).locator("[data-finding]").last()).toHaveAttribute(
      "data-finding-state",
      "done",
      { timeout: 60_000 },
    );
    console.log(`The last of ${findingCount} findings is done after ${Date.now() - startedAt} ms`);
    await testInfo.attach("finding-checks", {
      body: JSON.stringify(reports, null, 2),
      contentType: "application/json",
    });
    const report = reports.at(-1)!;
    expect(isWithinBudget(report), describeReport("Findings with changes", report)).toBe(true);
  } finally {
    await provider.close();
    await adaPage.context().close();
  }
});
