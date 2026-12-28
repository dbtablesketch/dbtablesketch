// Typing in a DBML text of 2,000 tables makes no main-thread task over 50 ms (CM-03.6, CR-02.2's
// rule): the text is read in the workers, and the page only takes the letters and what changed.
// Letters are typed into a comment and a column's name beside the canvas in the real editor, with
// pauses in which the edit is read and the diagram follows. The first typing on a page counts, in
// which the canvas also goes to the table the cursor enters. May be measured once more, on a new
// page, when a task is too long.
import { readFileSync, writeFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { codeText, showView } from "../e2e/code-mode-pages";
import { withoutFileSystemAccess } from "../e2e/diagram-files";
import {
  describeRound,
  longestTaskOf,
  typeAndMeasure,
  type TypingRound,
} from "./code-typing-pages";
import { generateLargeDbml } from "./large-dbml";

const { tableCount: tableTotal, longestTypingTaskMilliseconds: longestTaskMilliseconds } = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { dbmlSync: { tableCount: number; longestTypingTaskMilliseconds: number } }
).dbmlSync;

/** Opens the text as a new diagram. */
async function openDbmlFile(page: Page, filePath: string): Promise<void> {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (await chooser).setFiles(filePath);
}

/** Opens the text beside the canvas, ready for typing. */
async function openLargeCode(page: Page, filePath: string): Promise<void> {
  await openDbmlFile(page, filePath);
  await expect(page.getByTestId("status-bar")).toContainText(`${tableTotal} tables`, {
    timeout: 60_000,
  });
  await showView(page, "Split");
  await expect(codeText(page)).not.toHaveAttribute("aria-readonly", "true");
  // The first reading of the text ends before the measurement.
  await page.waitForTimeout(3000);
}

test(`CM-03.6 typing in a DBML text of ${tableTotal} tables makes no main-thread task over ${longestTaskMilliseconds} ms`, async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const filePath = testInfo.outputPath("large.dbml");
  writeFileSync(filePath, generateLargeDbml(tableTotal));
  const attempts: TypingRound[][] = [];
  const isWithinBudget = (rounds: TypingRound[]) =>
    rounds.every((round) => longestTaskOf(round) <= longestTaskMilliseconds);
  while (attempts.length < 2 && !attempts.some(isWithinBudget)) {
    // A page of its own for each try, so its first typing is the first one there.
    const { baseURL, viewport, storageState } = testInfo.project.use;
    const context = await browser.newContext({ baseURL, viewport, storageState });
    try {
      const page = await context.newPage();
      await openLargeCode(page, filePath);
      attempts.push([await typeAndMeasure(page, 0), await typeAndMeasure(page, 1)]);
    } finally {
      await context.close();
    }
  }
  const line = `Tasks over 50 ms while typing: ${attempts
    .map(([first, second]) => `first ${describeRound(first!)}; second ${describeRound(second!)}`)
    .join("; then on a new page ")}`;
  console.log(line);
  const longFrames = attempts.flat().map((round) => round.longFrames);
  console.log(`Their long frames: ${JSON.stringify(longFrames)}`);
  await testInfo.attach("code-typing-long-tasks", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(isWithinBudget(attempts.at(-1)!), line).toBe(true);
});

// Fails nothing: how much room is left on a computer half as fast, so that a later change shows. A
// runner's own speed varies, so the browser slows the page itself (#1079).
test("the longest tasks of typing on a page slowed to half speed, for the log", async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const filePath = testInfo.outputPath("large.dbml");
  writeFileSync(filePath, generateLargeDbml(tableTotal));
  const { baseURL, viewport, storageState } = testInfo.project.use;
  const context = await browser.newContext({ baseURL, viewport, storageState });
  try {
    const page = await context.newPage();
    // Kept open: the slowdown ends with its session.
    const session = await context.newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: 2 });
    await openLargeCode(page, filePath);
    await browser.startTracing(page, {
      categories: ["blink.user_timing", "disabled-by-default-devtools.timeline"],
    });
    await typeAndMeasure(page, 0);
    await typeAndMeasure(page, 1);
    const { traceEvents } = JSON.parse((await browser.stopTracing()).toString("utf8")) as {
      traceEvents: TraceEvent[];
    };
    console.log(`Longest tasks of typing at half speed: ${longestTasksOf(traceEvents)}`);
  } finally {
    await context.close();
  }
});

type TraceEvent = { name: string; ts: number; dur?: number; pid: number; tid: number };

/** The five longest tasks of the page's main thread while typing, each with the step it began in. */
function longestTasksOf(events: readonly TraceEvent[]): string {
  const marks = events
    .filter(({ name }) => name.startsWith("step ") || name.startsWith("round "))
    .sort((first, second) => first.ts - second.ts);
  return events
    .flatMap(({ name, ts, dur = 0, pid, tid }) => {
      const step = marks.findLast((mark) => mark.ts <= ts);
      const isTyping = step && step.name !== "round ends" && step.pid === pid && step.tid === tid;
      return name === "RunTask" && isTyping
        ? [{ milliseconds: dur / 1000, after: (ts - step.ts) / 1000, stepName: step.name }]
        : [];
    })
    .sort((first, second) => second.milliseconds - first.milliseconds)
    .slice(0, 5)
    .map(
      ({ milliseconds, after, stepName }) =>
        `${milliseconds.toFixed(1)} ms (${after.toFixed(0)} ms after "${stepName}")`,
    )
    .join(", ");
}
