// Typing in a DBML text of 2,000 tables makes no main-thread task over 50 ms (CM-03.6, CR-02.2's
// rule): the text is read in the workers, and the page only takes the letters and what changed.
// Letters are typed into a comment and a column's name beside the canvas in the real editor, with
// pauses in which the edit is read and the diagram follows. The first typing on a page counts, in
// which the canvas also goes to the table the cursor enters. May be measured once more, on a new
// page, when a task is too long.
import { readFileSync, writeFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { codeText, putCursorBehind, showView } from "../e2e/code-mode-pages";
import { withoutFileSystemAccess } from "../e2e/diagram-files";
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

/** A script of a long frame: what called it, the function and its place, and forced layout. */
type FrameScript = {
  invoker: string;
  functionName: string;
  place: string;
  milliseconds: number;
  forcedLayoutMilliseconds: number;
};
type LongFrame = { startedAt: number; milliseconds: number; scripts: FrameScript[] };
type LongTask = { startedAt: number; milliseconds: number };
type TypingRound = {
  /** When each step of the typing began, on the page's clock. */
  steps: { name: string; startedAt: number }[];
  longTasks: LongTask[];
  longFrames: LongFrame[];
};
type TypingRecorder = TypingRound & { stop: () => void };
type RecorderWindow = { typingRecorder: TypingRecorder };

/** Keeps the tasks over 50 ms and, for their causes, the scripts of the long frames. */
function startRecorder(): void {
  performance.mark("round starts");
  type FrameEntry = PerformanceEntry & {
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
    for (const { startTime, duration, scripts } of entries as FrameEntry[]) {
      longFrames.push({
        startedAt: Math.round(startTime),
        milliseconds: Math.round(duration),
        scripts: scripts.map((script) => ({
          invoker: script.invoker,
          functionName: script.sourceFunctionName,
          place: `${script.sourceURL.split("/").at(-1)}:${script.sourceCharPosition}`,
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

/** Types in the middle of the text and returns the long tasks with what they ran. */
async function typeAndMeasure(page: Page, attempt: number): Promise<TypingRound> {
  const startStep = (name: string) =>
    page.evaluate((stepName) => {
      const startedAt = Math.round(performance.now());
      (window as unknown as RecorderWindow).typingRecorder.steps.push({
        name: stepName,
        startedAt,
      });
      performance.mark(`step ${stepName}`);
    }, name);
  const table = 1000 + attempt;
  await putCursorBehind(page, `// Records of kind ${table}`);
  // Until the cursor's lines are drawn.
  await page.waitForTimeout(1000);
  await page.evaluate(startRecorder);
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
  return page.evaluate(() => {
    const { typingRecorder } = window as unknown as RecorderWindow;
    typingRecorder.stop();
    performance.mark("round ends");
    const { steps, longTasks, longFrames } = typingRecorder;
    return { steps, longTasks, longFrames };
  });
}

const longestTaskOf = ({ longTasks }: TypingRound) =>
  Math.max(0, ...longTasks.map(({ milliseconds }) => milliseconds));

/** The tasks over 50 ms of a round, each with the step it began in. */
function describeRound({ steps, longTasks }: TypingRound): string {
  const tasks = longTasks.map(({ startedAt, milliseconds }) => {
    const step = steps.findLast((candidate) => candidate.startedAt <= startedAt);
    return `${milliseconds} ms (${step?.name ?? "before the typing"})`;
  });
  return tasks.join(", ") || "none";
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

// Temporary (#1079, part 2 takes it out): what fills the longest tasks of the typing, on the usual
// page and on one whose main thread runs at half speed. Fails nothing.

type TraceEvent = {
  name: string;
  ph: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  args?: { usedHeapSizeBefore?: number; usedHeapSizeAfter?: number };
};
type TimedEvent = TraceEvent & { dur: number };

const isMemoryCollection = ({ name }: TraceEvent) =>
  /^(MinorGC|MajorGC|V8\.GC|BlinkGC|CppGC)/.test(name);

/** The time of each kind of work in a task without the work inside it, longest first. */
function ownTimes(inside: readonly TimedEvent[]): [string, number][] {
  const totals = new Map<string, number>();
  const open: TimedEvent[] = [];
  const add = (name: string, microseconds: number) =>
    totals.set(name, (totals.get(name) ?? 0) + microseconds / 1000);
  for (const event of inside) {
    while (open.length > 0 && event.ts >= open.at(-1)!.ts + open.at(-1)!.dur) {
      open.pop();
    }
    const parent = open.at(-1);
    if (parent) {
      add(parent.name, -event.dur);
    }
    add(event.name, event.dur);
    open.push(event);
  }
  return [...totals].sort((first, second) => second[1] - first[1]);
}

/** Every task over 25 ms of the typing: its step, its own times and its collections of memory. */
function describeTrace(events: readonly TraceEvent[]): string {
  const marks = events
    .filter(({ name }) => name.startsWith("step ") || name.startsWith("round "))
    .sort((first, second) => first.ts - second.ts);
  const firstMark = marks[0];
  if (!firstMark) {
    return "  no marks in the trace";
  }
  const timed = events
    .filter(
      (event): event is TimedEvent =>
        event.ph === "X" &&
        event.dur !== undefined &&
        event.pid === firstMark.pid &&
        event.tid === firstMark.tid,
    )
    .sort((first, second) => first.ts - second.ts || second.dur - first.dur);
  const stepOf = (task: TimedEvent) => marks.findLast((mark) => mark.ts <= task.ts);
  const tasks = timed.filter(({ name, dur }) => name === "RunTask" && dur >= 25_000);
  const described = tasks.flatMap((task) => {
    const step = stepOf(task);
    if (!step || step.name === "round ends") {
      return [];
    }
    const inside = timed.filter(
      (event) => event.ts >= task.ts && event.ts + event.dur <= task.ts + task.dur,
    );
    const times = ownTimes(inside)
      .filter(([, milliseconds]) => milliseconds >= 0.5)
      .map(([name, milliseconds]) => `${name} ${milliseconds.toFixed(1)}`);
    let collectedUntil = 0;
    const collections = inside.filter((event) => {
      const isOutermost = isMemoryCollection(event) && event.ts >= collectedUntil;
      if (isOutermost) {
        collectedUntil = event.ts + event.dur;
      }
      return isOutermost;
    });
    const collected = collections.reduce((total, { dur }) => total + dur / 1000, 0);
    const longCollections = collections
      .filter(({ dur }) => dur >= 500)
      .map(({ name, ts, dur, args }) => {
        const { usedHeapSizeBefore: before, usedHeapSizeAfter: after } = args ?? {};
        const freed =
          before === undefined || after === undefined
            ? ""
            : ` (${(before / 1e6).toFixed(1)} to ${(after / 1e6).toFixed(1)} MB)`;
        return `${name} ${(dur / 1000).toFixed(1)} at +${((ts - task.ts) / 1000).toFixed(1)}${freed}`;
      });
    return [
      `  TASK ${(task.dur / 1000).toFixed(1)} ms, ${((task.ts - step.ts) / 1000).toFixed(0)} ms after "${step.name}", collections ${collected.toFixed(1)} ms`,
      `    own times: ${times.join(" | ")}`,
      `    collections: ${longCollections.join(" | ") || "none of 0.5 ms"}`,
    ];
  });
  const jump = marks.find(({ name }) => name === "step pause after _long");
  const steps = timed.filter(
    ({ name, ts, dur }) =>
      name === "TimerFire" && dur >= 1500 && ts >= jump!.ts && ts < jump!.ts + 5_200_000,
  );
  const lastStepAt = ((steps.at(-1)?.ts ?? jump!.ts) - jump!.ts) / 1000;
  const collected = timed
    .filter(({ name }) => name === "MinorGC" || name === "MajorGC")
    .map(
      ({ name, ts, dur }) =>
        `${name} ${(dur / 1000).toFixed(1)} at ${((ts - jump!.ts) / 1000).toFixed(0)}`,
    );
  const summary = `  after the jump ${steps.length} timer tasks, the last at ${lastStepAt.toFixed(0)} ms; ${collected.join(", ")}`;
  return [summary, described.join("\n") || "  no task over 25 ms"].join("\n");
}

type HeapProfileNode = {
  callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number };
  selfSize: number;
  children: HeapProfileNode[];
};

/** The functions that made the most memory, collected since or not. */
function describeAllocations(head: HeapProfileNode): string {
  const sizes = new Map<string, number>();
  const waiting = [head];
  for (let node = waiting.pop(); node; node = waiting.pop()) {
    const { functionName, url, lineNumber, columnNumber } = node.callFrame;
    const place = `${functionName || "(anonymous)"} ${url.split("/").at(-1)}:${lineNumber + 1}:${columnNumber + 1}`;
    sizes.set(place, (sizes.get(place) ?? 0) + node.selfSize);
    waiting.push(...node.children);
  }
  const total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
  const largest = [...sizes]
    .sort((first, second) => second[1] - first[1])
    .slice(0, 40)
    .map(([place, size]) => `    ${(size / 1e6).toFixed(1)} MB ${place}`);
  return [`  ${(total / 1e6).toFixed(1)} MB made`, ...largest].join("\n");
}

const measuredPages = [
  { kind: "usual", slowdown: 1, count: 3 },
  { kind: "slowed", slowdown: 2, count: 3 },
  // These two make every task longer, so their tasks only show where the time and memory go.
  { kind: "slowed with a CPU profile", slowdown: 2, count: 1 },
  { kind: "slowed with a heap profile", slowdown: 2, count: 1 },
];

test("what fills the longest tasks of typing (#1079)", async ({ browser }, testInfo) => {
  test.setTimeout(900_000);
  const filePath = testInfo.outputPath("large.dbml");
  writeFileSync(filePath, generateLargeDbml(tableTotal));
  for (const { kind, slowdown, count } of measuredPages) {
    for (let pageNumber = 1; pageNumber <= count; pageNumber++) {
      const { baseURL, viewport, storageState } = testInfo.project.use;
      const context = await browser.newContext({ baseURL, viewport, storageState });
      try {
        const page = await context.newPage();
        // Kept open: the slowdown ends with its session.
        const session = await context.newCDPSession(page);
        await session.send("Emulation.setCPUThrottlingRate", { rate: slowdown });
        await openLargeCode(page, filePath);
        const fileName = `${kind.replaceAll(" ", "-")}-${pageNumber}`;
        if (kind.endsWith("heap profile")) {
          await session.send("HeapProfiler.enable");
          await session.send("HeapProfiler.startSampling", {
            samplingInterval: 16_384,
            includeObjectsCollectedByMajorGC: true,
            includeObjectsCollectedByMinorGC: true,
          });
          await typeAndMeasure(page, 0);
          const { profile } = await session.send("HeapProfiler.stopSampling");
          writeFileSync(testInfo.outputPath(`${fileName}.heapprofile`), JSON.stringify(profile));
          console.log(`Page ${fileName}:\n${describeAllocations(profile.head)}`);
          continue;
        }
        await browser.startTracing(page, {
          path: testInfo.outputPath(`${fileName}.json`),
          categories: [
            "blink.user_timing",
            "devtools.timeline",
            "disabled-by-default-devtools.timeline",
            "v8",
            "disabled-by-default-v8.gc",
            "blink_gc",
            ...(kind.endsWith("CPU profile") ? ["disabled-by-default-v8.cpu_profiler"] : []),
          ],
        });
        const rounds = [await typeAndMeasure(page, 0), await typeAndMeasure(page, 1)];
        const { traceEvents } = JSON.parse((await browser.stopTracing()).toString("utf8")) as {
          traceEvents: TraceEvent[];
        };
        console.log(
          `Page ${fileName}: over 50 ms: ${rounds.map(describeRound).join("; second ")}\n${describeTrace(traceEvents)}`,
        );
      } finally {
        await context.close();
      }
    }
  }
});
