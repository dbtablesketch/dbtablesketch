// What a long task of a counted attempt was made of (#1485): the garbage collections in it, from a
// browser trace with the collector's categories alone, and how fast the machine was at the time.
// Nothing here decides whether a test passes; it is for reading the log of a miss.
import { cpus } from "node:os";

import type { Browser, Page } from "@playwright/test";

/** When a long task began, in the page's own time (`performance.now()`), and how long it took. */
export type LongTaskSpan = { startTime: number; duration: number };

/** The parts of a trace's event that are read here; its times are in microseconds. */
export type CollectionEvent = {
  name: string;
  ph: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  args?: { type?: string };
};

type Span = { start: number; end: number };

/** The fewest categories that show each collection with its kind, its time and its reason. */
const collectionCategories = ["v8", "disabled-by-default-v8.gc", "blink.user_timing"];

/** Ties the trace's clock to the page's, and names the page's main thread. */
const clockMark = "dbtablesketch-collections-clock";

/** The steps of a full collection that say what made it long. */
const collectionSteps: Record<string, string> = {
  "V8.GC_MC_MARK": "marking",
  "V8.GC_MC_MARK_EMBEDDER_TRACING": "marking the page's elements",
  "V8.GC_MC_CLEAR": "clearing",
  "V8.GC_MC_EVACUATE": "moving",
};

/** COLLECTION_TRACING=off measures without the trace, to see what the trace itself costs. */
const isTracingCollections = process.env.COLLECTION_TRACING !== "off";

const milliseconds = (microseconds: number) => `${(microseconds / 1000).toFixed(1)} ms`;

const spanOf = ({ ts, dur = 0 }: CollectionEvent): Span => ({ start: ts, end: ts + dur });

const isInside = (inner: Span, outer: Span) => inner.start >= outer.start && inner.end <= outer.end;

const overlapOf = (one: Span, other: Span) =>
  Math.max(0, Math.min(one.end, other.end) - Math.max(one.start, other.start));

/** The time of a task that is covered by any of the spans, counted once where they overlap. */
function coveredTime(task: Span, spans: readonly Span[]): number {
  let covered = 0;
  let coveredUntil = task.start;
  for (const { start, end } of spans.toSorted((one, other) => one.start - other.start)) {
    covered += overlapOf({ start: Math.max(start, coveredUntil), end }, task);
    coveredUntil = Math.max(coveredUntil, end);
  }
  return covered;
}

const isWholeCollection = ({ name }: CollectionEvent) => name === "MajorGC" || name === "MinorGC";

/** One collection: its kind, its time, its reason, and the long steps of a full one. */
function describeCollection(collection: CollectionEvent, events: readonly CollectionEvent[]) {
  // The browser marks the page's elements in many short steps, so each kind is added up.
  const steps = Object.entries(collectionSteps)
    .map(([name, step]) => {
      const time = events
        .filter((event) => event.name === name && isInside(spanOf(event), spanOf(collection)))
        .reduce((sum, { dur = 0 }) => sum + dur, 0);
      return { step, time };
    })
    .filter(({ time }) => collection.name === "MajorGC" && time >= 1000)
    .map(({ step, time }) => `${step} ${milliseconds(time)}`);
  return (
    `${collection.name} ${milliseconds(collection.dur!)} (${collection.args?.type ?? "no reason given"}` +
    `${steps.length > 0 ? `; ${steps.join(", ")}` : ""})`
  );
}

/**
 * A line for each long task: its length, the collections in it, and what is left without them. Then
 * a line for all collections of the attempt. `markedAt` is the page's time of the clock mark.
 */
export function describeCollections(
  events: readonly CollectionEvent[],
  longTasks: readonly LongTaskSpan[],
  markedAt: number,
): string[] {
  const mark = events.find(({ name }) => name === clockMark);
  if (mark === undefined) {
    return ["collections: not known, the trace has no mark of the page's clock"];
  }
  const ofCollector = events.filter(
    ({ name, ph, dur, pid, tid }) =>
      ph === "X" &&
      dur !== undefined &&
      pid === mark.pid &&
      tid === mark.tid &&
      /^(?:MajorGC|MinorGC|V8\.GC)/.test(name),
  );
  const collections = ofCollector.filter(isWholeCollection);
  // The marking done in small steps between the page's own work, before a full collection ends it.
  const markingSteps = ofCollector.filter(({ name }) => name === "V8.GC_MC_INCREMENTAL");
  const taskSpanOf = ({ startTime, duration }: LongTaskSpan): Span => {
    const start = mark.ts + (startTime - markedAt) * 1000;
    return { start, end: start + duration * 1000 };
  };
  const taskLines = longTasks.map((longTask) => {
    const { duration } = longTask;
    const task = taskSpanOf(longTask);
    const isInTask = (event: CollectionEvent) => overlapOf(spanOf(event), task) > 0;
    const found = collections
      .filter(isInTask)
      .map((collection) => describeCollection(collection, ofCollector));
    const stepsInTask = markingSteps.filter(isInTask);
    if (stepsInTask.length > 0) {
      const time = coveredTime(task, stepsInTask.map(spanOf));
      found.push(`${stepsInTask.length} steps of marking ${milliseconds(time)}`);
    }
    const collecting = coveredTime(task, ofCollector.map(spanOf));
    return (
      `long task of ${duration.toFixed(0)} ms: ${found.join(", ") || "no collection"}; ` +
      `without collecting ${milliseconds(duration * 1000 - collecting)}`
    );
  });
  const summaryOf = (name: string) => {
    const ofKind = collections
      .filter((event) => event.name === name)
      .toSorted((one, other) => other.dur! - one.dur!);
    const longest = ofKind[0];
    if (longest === undefined) {
      return `no ${name}`;
    }
    // The browser tells of no long task when a collection runs as a task of its own.
    const isInLongTask = longTasks.some((task) => overlapOf(spanOf(longest), taskSpanOf(task)) > 0);
    return (
      `${ofKind.length} ${name}, the longest ${isInLongTask ? "in" : "outside"} a long task: ` +
      describeCollection(longest, ofCollector)
    );
  };
  return [
    ...(taskLines.length > 0 ? taskLines : ["no long task"]),
    `collections of the attempt: ${summaryOf("MajorGC")}; ${summaryOf("MinorGC")}`,
  ];
}

/** A running trace of the collections; `stop` tells what the long tasks were made of. */
export type CollectionTrace = {
  stop: (longTasks: readonly LongTaskSpan[]) => Promise<string[]>;
};

/**
 * Traces the collections of a page until `stop`. The page may not be loaded anew in between, since its
 * clock would start again. The browser makes one trace at a time.
 */
export async function traceCollections(page: Page): Promise<CollectionTrace> {
  const browser = page.context().browser();
  if (!isTracingCollections || browser === null) {
    return { stop: async () => ["collections: not traced"] };
  }
  await browser.startTracing(page, { categories: collectionCategories });
  const markedAt = await page.evaluate((name) => performance.mark(name).startTime, clockMark);
  return {
    stop: async (longTasks) => {
      const { traceEvents } = JSON.parse((await browser.stopTracing()).toString("utf8")) as {
        traceEvents: CollectionEvent[];
      };
      return describeCollections(traceEvents, longTasks, markedAt);
    },
  };
}

/**
 * How long a fixed piece of work takes: one JSON text of a fixed size read and written, five times.
 * It has a page of its own, so the page that is measured does not get its garbage.
 */
export async function timeFixedWork(browser: Browser): Promise<number[]> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const durations = await page.evaluate(() => {
    const text = JSON.stringify(
      Array.from({ length: 20_000 }, (_, number) => ({
        id: `table-${number}`,
        name: `customer_orders_${number}`,
        position: { x: number * 360, y: number * 220 },
        columns: ["id", "created_at", "updated_at"],
      })),
    );
    return Array.from({ length: 5 }, () => {
      const start = performance.now();
      JSON.stringify(JSON.parse(text));
      return performance.now() - start;
    });
  });
  await context.close();
  return durations;
}

/** Runs a speed test and logs the machine's speed before and after it, with its processor. */
export async function withMachineSpeed(
  browser: Browser,
  what: string,
  runTest: () => Promise<void>,
): Promise<void> {
  const logSpeed = async (moment: string) => {
    const durations = await timeFixedWork(browser);
    console.log(
      `Machine speed ${moment} ${what}: fixed work ` +
        `${durations.map((duration) => duration.toFixed(1)).join(", ")} ms on ${cpus()[0]?.model ?? "an unknown processor"}`,
    );
  };
  await logSpeed("before");
  try {
    await runTest();
  } finally {
    await logSpeed("after");
  }
}

/** What the page holds once what can go is gone: the collector walks through all of it each time. */
export async function describeKeptMemory(page: Page): Promise<string> {
  await page.requestGC();
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const { metrics } = await session.send("Performance.getMetrics");
  await session.detach();
  const valueOf = (name: string) => metrics.find((metric) => metric.name === name)?.value ?? NaN;
  return (
    `kept: ${(valueOf("JSHeapUsedSize") / 1_000_000).toFixed(1)} MB of the scripts, ` +
    `${valueOf("Nodes")} nodes, ${valueOf("JSEventListeners")} listeners`
  );
}
