// Merging two versions of a large diagram never blocks the page (PG-19.9; the `merge` budget in
// performance-budgets.json, PF-03.2). A generated diagram is opened from a linked file, changed here and
// in the file, and saved: from Save until the merged file is written every main-thread task over 50 ms is
// kept, with the dialog, Theirs for all and Merge between. It may be measured once more, on a fresh
// page, when it misses. The changes here are made by the app's own core, as one step of the editor.
// While it is measured everything is found by CSS: a search by role walks through the whole page of
// thousands of tables, in a task that is Playwright's and not the app's.
import { readFileSync } from "node:fs";

import type { Diagram, Operation } from "@dbtablesketch/core-protocol";
import { expect, test, type Page } from "@playwright/test";

import { staticBuildDiagrams } from "../e2e/browser-diagrams";
import { generateDiagram, waitForCanvas } from "../e2e/canvas-diagrams";
import {
  chooseDeviceFile,
  putDeviceFile,
  readDeviceFile,
  useDeviceFiles,
} from "../e2e/device-files";
import { autosaveOffStorageState } from "../e2e/first-visit-answered";
import { message, pressSave } from "../e2e/merge-pages";
import { saveStatus } from "../e2e/saving-editor-pages";
import { appOrigin } from "../../playwright.config";
import {
  isSavingTraces,
  longestTaskWorkOf,
  savedTraceCategories,
  type TraceEvent,
} from "./canvas-speed-pages";
import { askCore, installCoreRequests } from "./core-requests";
import { traceCollections, withMachineSpeed } from "./garbage-collections";

type MergeBudget = {
  tableCount: number;
  changesOnEachSide: number;
  conflicts: number;
  longestTaskMilliseconds: number;
  attempts: number;
};

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { merge: MergeBudget }
).merge;

const fileName = "large.dbts.json";
/** The tables changed here; the last ones of them are changed in the file too. */
const firstTableOfTheFile = budget.changesOnEachSide - budget.conflicts;

type LongTask = { startedAt: number; milliseconds: number };
type PageRecorder = { longTasks: LongTask[]; longFrames: unknown[] };
type RecorderWindow = { mergeRecorder: PageRecorder };
type MergeMeasurement = {
  askedMilliseconds: number;
  mergedMilliseconds: number;
  longTasks: (LongTask & { during: string })[];
  /** Every frame over 50 ms with its scripts, so that a long task names its cause. */
  longFrames: unknown[];
  /** The garbage collections in each long task; no budget reads them. */
  collections: string[];
};

function installRecorder() {
  const recorder: PageRecorder = { longTasks: [], longFrames: [] };
  (window as unknown as RecorderWindow).mergeRecorder = recorder;
  new PerformanceObserver((list) => {
    for (const { startTime, duration } of list.getEntries()) {
      recorder.longTasks.push({ startedAt: startTime, milliseconds: duration });
    }
  }).observe({ type: "longtask" });
  new PerformanceObserver((list) => {
    recorder.longFrames.push(...list.getEntries().map((entry) => entry.toJSON()));
  }).observe({ type: "long-animation-frame" });
}

const largeDiagramText = () =>
  generateDiagram(budget.tableCount, { groupSize: 25, badgeEvery: 3, enumEvery: 5 }).text;
const pageClock = (page: Page) => page.evaluate(() => performance.now());
const nameColumnOf = ({ schema }: Diagram, tableNumber: number) =>
  schema.tables[tableNumber]!.columns.find(({ name }) => name === "name")!;

/** Comments on a column of each table, and a new column in every fifth that only the file changes. */
function changedInTheFile(diagramText: string): string {
  const diagram = JSON.parse(diagramText) as Diagram;
  for (let change = 0; change < budget.changesOnEachSide; change++) {
    const tableNumber = firstTableOfTheFile + change;
    const column = nameColumnOf(diagram, tableNumber);
    if (change >= budget.conflicts && change % 5 === 0) {
      diagram.schema.tables[tableNumber]!.columns.push({
        ...structuredClone(column),
        id: `added-elsewhere-${tableNumber}`,
        name: "added_elsewhere",
      });
    } else {
      column.comment = "Written elsewhere";
    }
  }
  return JSON.stringify(diagram);
}

function changesMadeHere(diagramText: string): Operation[] {
  const diagram = JSON.parse(diagramText) as Diagram;
  return Array.from({ length: budget.changesOnEachSide }, (_, tableNumber) => ({
    op: "column.update",
    id: nameColumnOf(diagram, tableNumber).id,
    set: { comment: "Written here" },
  }));
}

/** The diagram open from its file and changed on both sides, with nothing left to do. */
async function prepareMerge(page: Page, diagramText: string): Promise<void> {
  await page.addInitScript(installCoreRequests);
  await page.addInitScript(installRecorder);
  await useDeviceFiles(page);
  await page.goto(staticBuildDiagrams.listAddress);
  await putDeviceFile(page, fileName, diagramText);
  await chooseDeviceFile(page, "open", fileName);
  await page.getByRole("button", { name: "Open file" }).click();
  await waitForCanvas(page);
  await pressSave(page);
  await expect(message(page, `Saved to ${fileName}`)).toBeVisible({ timeout: 60_000 });
  await askCore(page, "apply", {
    label: "Write comments",
    merge_key: null,
    ops: changesMadeHere(diagramText),
  });
  await putDeviceFile(page, fileName, changedInTheFile(diagramText));
  // The recovery draft of the changes is written by then.
  await page.waitForTimeout(3_000);
  // What opening the diagram and writing the file from here left behind is collected before.
  await page.requestGC();
}

const dialogStatus = (page: Page) => page.locator("[data-merge-dialog] [role=status]");
const buttonInDialog = (page: Page, text: string) =>
  page.locator("[data-merge-dialog] button").filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) });

/** Save, Theirs for all and Merge, until the merged file is written. */
async function merge(
  page: Page,
): Promise<Record<"startedAt" | "askedAt" | "answeredAt" | "mergedAt", number>> {
  const startedAt = await pageClock(page);
  await pressSave(page);
  await expect(dialogStatus(page)).toHaveText(`Theirs chosen for 0 of ${budget.conflicts}`, {
    timeout: 60_000,
  });
  const askedAt = await pageClock(page);
  await buttonInDialog(page, "Theirs for all").click();
  await expect(dialogStatus(page)).toHaveText(
    `Theirs chosen for ${budget.conflicts} of ${budget.conflicts}`,
  );
  const answeredAt = await pageClock(page);
  await buttonInDialog(page, "Merge").click();
  await expect(
    message(page, `Merged ${budget.changesOnEachSide} changes from ${fileName}.`),
  ).toBeVisible({ timeout: 60_000 });
  await expect(saveStatus(page)).toHaveText(/^saved/);
  const mergedAt = await pageClock(page);
  // Tasks are told a moment after they end, and the canvas may still draw.
  await page.waitForTimeout(500);
  return { startedAt, askedAt, answeredAt, mergedAt };
}

async function measureMerge(page: Page, diagramText: string): Promise<MergeMeasurement> {
  await prepareMerge(page, diagramText);
  const collectionTrace = await traceCollections(page);
  const { startedAt, askedAt, answeredAt, mergedAt } = await merge(page);
  const { longTasks, longFrames } = await page.evaluate(
    () => (window as unknown as RecorderWindow).mergeRecorder,
  );
  const measuredTasks = longTasks.filter((task) => task.startedAt >= startedAt);
  const collections = await collectionTrace.stop(
    measuredTasks.map((task) => ({ startTime: task.startedAt, duration: task.milliseconds })),
  );
  const saved = JSON.parse((await readDeviceFile(page, fileName))!) as Diagram;
  expect(nameColumnOf(saved, 0).comment).toBe("Written here");
  expect(nameColumnOf(saved, firstTableOfTheFile).comment).toBe("Written elsewhere");
  return {
    askedMilliseconds: askedAt - startedAt,
    mergedMilliseconds: mergedAt - answeredAt,
    longTasks: measuredTasks.map((task) => ({
      ...task,
      during:
        task.startedAt < askedAt
          ? "comparing"
          : task.startedAt < answeredAt
            ? "choosing"
            : "merging",
    })),
    collections,
    longFrames: longFrames.filter(
      (frame) => (frame as { startTime: number }).startTime >= startedAt,
    ),
  };
}

const longestTask = ({ longTasks }: MergeMeasurement) =>
  Math.max(0, ...longTasks.map(({ milliseconds }) => milliseconds));

const describeMeasurement = (measurement: MergeMeasurement) =>
  `asked after ${measurement.askedMilliseconds.toFixed(0)} ms, saved ${measurement.mergedMilliseconds.toFixed(0)} ms after the answer, long tasks: ${
    measurement.longTasks
      .map(({ milliseconds, during }) => `${milliseconds.toFixed(0)} ms ${during}`)
      .join(", ") || "none"
  }; ${measurement.collections.join(" | ")}`;

test(`PG-19.9 merging two versions of ${budget.tableCount} tables makes no main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  browser,
}, testInfo) => {
  test.setTimeout(300_000);
  const attempts: MergeMeasurement[] = [];
  await withMachineSpeed(browser, "a merge", async () => {
    while (
      attempts.length < budget.attempts &&
      !attempts.some((attempt) => longestTask(attempt) <= budget.longestTaskMilliseconds)
    ) {
      // A fresh context each attempt, so nothing from the last one is stored.
      const context = await browser.newContext({
        baseURL: testInfo.project.use.baseURL,
        viewport: testInfo.project.use.viewport,
        // Nothing is saved before the test does.
        storageState: autosaveOffStorageState(appOrigin),
      });
      try {
        attempts.push(await measureMerge(await context.newPage(), largeDiagramText()));
      } finally {
        await context.close();
      }
    }
  });
  const line = `A merge in ${budget.tableCount} tables: ${attempts.map(describeMeasurement).join("; then ")}`;
  console.log(line);
  if (attempts.length > 1) {
    console.log(`Its long frames: ${JSON.stringify(attempts.at(-1)!.longFrames)}`);
  }
  await testInfo.attach("merge-long-tasks", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(longestTask(attempts.at(-1)!), line).toBeLessThanOrEqual(budget.longestTaskMilliseconds);
});

// Fails nothing: a trace slows the page, so it is made apart, and is kept with the job's results.
test("what the longest tasks of a merge do, for the log", async ({ browser }, testInfo) => {
  test.skip(!isSavingTraces, "traces are made in CI, or with CANVAS_TRACE=1");
  test.setTimeout(300_000);
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    viewport: testInfo.project.use.viewport,
    storageState: autosaveOffStorageState(appOrigin),
  });
  const page = await context.newPage();
  await prepareMerge(page, largeDiagramText());
  const path = testInfo.outputPath("merge.json");
  await browser.startTracing(page, { categories: savedTraceCategories, path });
  await merge(page);
  await browser.stopTracing();
  const { traceEvents } = JSON.parse(readFileSync(path, "utf8")) as { traceEvents: TraceEvent[] };
  console.log(`A merge, traced:\n  ${longestTaskWorkOf(traceEvents).join("\n  ")}`);
  await context.close();
});
