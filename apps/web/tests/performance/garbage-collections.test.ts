// What the log says of the garbage collections in a long task (#1485), read from a few events of a
// trace of 2026-12-31 (an open review that follows changes), with the times counted from its full
// collection. It needs no page, and is
// not a `.spec.ts`, since each of those holds a budget (scripts/performance-budgets.test.ts).
import { expect, test } from "@playwright/test";

import { type CollectionEvent, describeCollections } from "./garbage-collections";

const mainThread = { pid: 6996, tid: 6996 };

const event = (name: string, ts: number, dur: number, type?: string): CollectionEvent => ({
  name,
  ph: "X",
  ts,
  dur,
  ...mainThread,
  args: { type },
});

/** The page's clock is at 1,000 ms where the trace's is at -10,000 microseconds. */
const markedAt = 1000;
const clockMark: CollectionEvent = {
  name: "dbtablesketch-collections-clock",
  ph: "I",
  ts: -10_000,
  ...mainThread,
};

const savedEvents: CollectionEvent[] = [
  clockMark,
  event("V8.GC_MC_INCREMENTAL", -2193, 1145),
  event("V8.GC_MC_INCREMENTAL", -31, 6),
  event("MajorGC", 0, 16_910, "finalize incremental marking via task"),
  event("V8.GC_MARK_COMPACTOR", 18, 16_717),
  event("V8.GC_MC_MARK", 46, 811),
  event("V8.GC_MC_MARK_EMBEDDER_TRACING", 287, 74),
  event("V8.GC_MC_CLEAR", 863, 1826),
  event("V8.GC_MC_EVACUATE", 5330, 10_296),
  event("V8.GC_MC_EVACUATE_COPY", 5377, 7137),
  event("MinorGC", 693_586, 18_190, "allocation failure"),
  event("V8.GC_SCAVENGER", 693_923, 17_686),
  // Another process collects at the same time, which is not the page's.
  { ...event("MajorGC", 100, 90_000, "idle task"), pid: 7001, tid: 7001 },
];

const summaryWith = (place: "in" | "outside") =>
  `collections of the attempt: 1 MajorGC, the longest ${place} a long task: MajorGC 16.9 ms ` +
  "(finalize incremental marking via task; clearing 1.8 ms, moving 10.3 ms); " +
  `1 MinorGC, the longest ${place} a long task: MinorGC 18.2 ms (allocation failure)`;

test("a long task names its collections, and what is left without them", () => {
  // The first begins 5 ms before the full collection, the second has the young collection in it.
  const longTasks = [
    { startTime: 1005, duration: 60 },
    { startTime: 1700, duration: 55 },
  ];
  expect(describeCollections(savedEvents, longTasks, markedAt)).toEqual([
    "long task of 60 ms: MajorGC 16.9 ms (finalize incremental marking via task; clearing 1.8 ms, " +
      "moving 10.3 ms), 2 steps of marking 1.2 ms; without collecting 41.9 ms",
    "long task of 55 ms: MinorGC 18.2 ms (allocation failure); without collecting 36.8 ms",
    summaryWith("in"),
  ]);
});

test("a long task without a collection says so, and so does an attempt without a long task", () => {
  expect(describeCollections(savedEvents, [{ startTime: 1200, duration: 54 }], markedAt)).toEqual([
    "long task of 54 ms: no collection; without collecting 54.0 ms",
    summaryWith("outside"),
  ]);
  expect(describeCollections(savedEvents, [], markedAt)).toEqual([
    "no long task",
    summaryWith("outside"),
  ]);
});

test("a trace without the page's clock says that nothing is known", () => {
  expect(describeCollections(savedEvents.slice(1), [], markedAt)).toEqual([
    "collections: not known, the trace has no mark of the page's clock",
  ]);
});
