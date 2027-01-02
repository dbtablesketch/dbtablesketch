// Typing in the text of `generateLargeDbml` with the page watched for long main-thread tasks (CM-03.6),
// for whoever is alone at it and with others here.
import type { Page } from "@playwright/test";

import { putCursorBehind } from "../e2e/code-mode-pages";

/** A script of a long frame: what called it, the function and its place, and forced layout. */
type FrameScript = {
  invoker: string;
  functionName: string;
  place: string;
  startedAt: number;
  milliseconds: number;
  forcedLayoutMilliseconds: number;
};
type LongFrame = {
  startedAt: number;
  milliseconds: number;
  /** When the browser began to style and lay out the page, until the frame's end; null if it did not. */
  styleAndLayoutStartedAt: number | null;
  scripts: FrameScript[];
};
type LongTask = { startedAt: number; milliseconds: number };
export type TypingRound = {
  /** When each step of the typing began, on the page's clock. */
  steps: { name: string; startedAt: number }[];
  longTasks: LongTask[];
  longFrames: LongFrame[];
};
type TypingRecorder = TypingRound & { stop: () => void };
type RecorderWindow = { typingRecorder: TypingRecorder };

/** Keeps the tasks over 50 ms and, for their causes, the scripts of the long frames. Runs in the page. */
export function startTypingRecorder(): void {
  performance.mark("round starts");
  type FrameEntry = PerformanceEntry & {
    styleAndLayoutStart: number;
    scripts: (PerformanceEntry & {
      invoker: string;
      sourceFunctionName: string;
      sourceURL: string;
      sourceCharPosition: number;
      forcedStyleAndLayoutDuration: number;
    })[];
  };
  const longTasks: LongTask[] = [];
  const longFrames: LongFrame[] = [];
  const keepTasks = (entries: PerformanceEntryList) => {
    for (const { startTime, duration } of entries) {
      longTasks.push({ startedAt: Math.round(startTime), milliseconds: Math.round(duration) });
    }
  };
  const keepFrames = (entries: PerformanceEntryList) => {
    for (const { startTime, duration, styleAndLayoutStart, scripts } of entries as FrameEntry[]) {
      longFrames.push({
        startedAt: Math.round(startTime),
        milliseconds: Math.round(duration),
        styleAndLayoutStartedAt: styleAndLayoutStart > 0 ? Math.round(styleAndLayoutStart) : null,
        scripts: scripts.map((script) => ({
          invoker: script.invoker,
          functionName: script.sourceFunctionName,
          place: `${script.sourceURL.split("/").at(-1)}:${script.sourceCharPosition}`,
          startedAt: Math.round(script.startTime),
          milliseconds: Math.round(script.duration),
          forcedLayoutMilliseconds: Math.round(script.forcedStyleAndLayoutDuration),
        })),
      });
    }
  };
  const taskObserver = new PerformanceObserver((list) => keepTasks(list.getEntries()));
  const frameObserver = new PerformanceObserver((list) => keepFrames(list.getEntries()));
  taskObserver.observe({ type: "longtask", buffered: false });
  frameObserver.observe({ type: "long-animation-frame", buffered: false });
  (window as unknown as RecorderWindow).typingRecorder = {
    steps: [],
    longTasks,
    longFrames,
    stop: () => {
      keepTasks(taskObserver.takeRecords());
      keepFrames(frameObserver.takeRecords());
      taskObserver.disconnect();
      frameObserver.disconnect();
    },
  };
}

/** Names what begins now, for the long tasks that come. */
export const startTypingStep = (page: Page, name: string): Promise<void> =>
  page.evaluate((stepName) => {
    const startedAt = Math.round(performance.now());
    (window as unknown as RecorderWindow).typingRecorder.steps.push({ name: stepName, startedAt });
    performance.mark(`step ${stepName}`);
  }, name);

/** Ends what `startTypingRecorder` began, and answers what it kept. */
export const stopTypingRecorder = (page: Page): Promise<TypingRound> =>
  page.evaluate(() => {
    const { typingRecorder } = window as unknown as RecorderWindow;
    typingRecorder.stop();
    performance.mark("round ends");
    const { steps, longTasks, longFrames } = typingRecorder;
    return { steps, longTasks, longFrames };
  });

/** Types in the middle of the text and returns the long tasks with what they ran. */
export async function typeAndMeasure(page: Page, attempt: number): Promise<TypingRound> {
  const startStep = (name: string) => startTypingStep(page, name);
  const table = 1000 + attempt;
  await putCursorBehind(page, `// Records of kind ${table}`);
  // Until the cursor's lines are drawn.
  await page.waitForTimeout(1000);
  await page.evaluate(startTypingRecorder);
  for (const word of [" one", " two"]) {
    await startStep(`typing${word}`);
    await page.keyboard.type(word, { delay: 40 });
    await startStep(`pause after${word}`);
    // The pause, and the edit's way to the diagram and back.
    await page.waitForTimeout(1200);
  }
  await startStep("moving the cursor");
  // Down to `  details text [null]`, and behind the name of the column.
  for (let line = 0; line < 10; line++) {
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Home");
  await page.keyboard.press("ControlOrMeta+ArrowRight");
  await startStep("typing _long");
  await page.keyboard.type("_long", { delay: 40 });
  await startStep("pause after _long");
  // The canvas goes to the table and draws around it, a few tables a frame, for a few seconds on a
  // slow computer; all of it counts.
  await page.waitForTimeout(5000);
  return stopTypingRecorder(page);
}

export const longestTaskOf = ({ longTasks }: TypingRound) =>
  Math.max(0, ...longTasks.map(({ milliseconds }) => milliseconds));

/** The tasks over 50 ms of a round, each with the step it began in. */
export function describeRound({ steps, longTasks }: TypingRound): string {
  const tasks = longTasks.map(({ startedAt, milliseconds }) => {
    const step = steps.findLast((candidate) => candidate.startedAt <= startedAt);
    return `${milliseconds} ms (${step?.name ?? "before the typing"})`;
  });
  return tasks.join(", ") || "none";
}
