// What the page does for the thumbnail and the share image, by name, for the causes of its long tasks
// (#1245). The built app has no such marks, so the calls to the browser that the drawing makes are
// timed: the text measurer's own canvas of 1 by 1 pixel begins a drawing, its first measured text ends
// the planning, and the SVG file ends the writing.
import type { Page } from "@playwright/test";

import { type TraceEvent, workInTask } from "./canvas-speed-pages";
import type { TypingRound } from "./code-typing-pages";

/** Something the page did; one that is waited for does not hold the page all the time. */
export type PictureSpan = {
  name: string;
  startedAt: number;
  milliseconds: number;
  isWaitedFor: boolean;
};
type RecorderWindow = { pictureSpans: PictureSpan[] };

/** Runs in the page, before the app does. */
export function installPictureRecorder(): void {
  const spans: PictureSpan[] = [];
  (window as unknown as RecorderWindow).pictureSpans = spans;
  const keep = (name: string, startedAt: number, isWaitedFor = false) => {
    const milliseconds = performance.now() - startedAt;
    if (milliseconds >= 1) {
      spans.push({ name, startedAt, milliseconds, isWaitedFor });
    }
  };
  let planningSince: number | null = null;
  let writingSince: number | null = null;
  const endPlanning = () => {
    if (planningSince !== null) {
      // The first step of the drawing waits for a pause meanwhile.
      keep("planning", planningSince, true);
      planningSince = null;
    }
  };
  const endWriting = () => {
    endPlanning();
    if (writingSince !== null) {
      keep("writing", writingSince);
      writingSince = null;
    }
  };

  const BrowserCanvas = window.OffscreenCanvas;
  window.OffscreenCanvas = class extends BrowserCanvas {
    constructor(width: number, height: number) {
      super(width, height);
      if (width === 1 && height === 1) {
        endWriting();
        planningSince = performance.now();
      }
    }
  };
  const BrowserBlob = window.Blob;
  window.Blob = class extends BrowserBlob {
    constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
      if (options?.type === "image/svg+xml") {
        endWriting();
      }
      super(parts, options);
    }
  };

  const contextPrototype = OffscreenCanvasRenderingContext2D.prototype;
  const measureText = contextPrototype.measureText;
  contextPrototype.measureText = function (text) {
    endPlanning();
    writingSince ??= performance.now();
    return measureText.call(this, text);
  };
  const sizeOf = ({ width, height }: { width: number; height: number }) => `${width} by ${height}`;
  const drawImage = contextPrototype.drawImage as (...values: unknown[]) => void;
  contextPrototype.drawImage = function (
    this: OffscreenCanvasRenderingContext2D,
    ...values: unknown[]
  ) {
    const startedAt = performance.now();
    drawImage.apply(this, values);
    keep(`painting ${sizeOf(this.canvas)}`, startedAt);
  };
  const getImageData = contextPrototype.getImageData;
  contextPrototype.getImageData = function (...values) {
    const startedAt = performance.now();
    const pixels = getImageData.apply(this, values);
    keep(`reading a pixel of ${sizeOf(this.canvas)}`, startedAt);
    return pixels;
  };

  const canvasPrototype = BrowserCanvas.prototype;
  const transferToImageBitmap = canvasPrototype.transferToImageBitmap;
  canvasPrototype.transferToImageBitmap = function () {
    const startedAt = performance.now();
    const picture = transferToImageBitmap.call(this);
    keep("handing the pixels over", startedAt);
    return picture;
  };
  const convertToBlob = canvasPrototype.convertToBlob;
  canvasPrototype.convertToBlob = async function (options) {
    const startedAt = performance.now();
    const file = convertToBlob.call(this, options);
    keep("starting the file", startedAt);
    try {
      return await file;
    } finally {
      keep("the file", startedAt, true);
    }
  };
  const decode = HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode = async function () {
    const startedAt = performance.now();
    try {
      await decode.call(this);
    } finally {
      keep("decoding", startedAt, true);
    }
  };

  // The share image is drawn from the stored diagram, which is written as a file again.
  const stringify = JSON.stringify;
  JSON.stringify = ((...values: Parameters<typeof stringify>) => {
    const startedAt = performance.now();
    const text = stringify(...values);
    keep("writing JSON", startedAt);
    return text;
  }) as typeof stringify;

  // The browser unpacks a worker's message when its data is first read.
  const messageData = Object.getOwnPropertyDescriptor(MessageEvent.prototype, "data")!;
  Object.defineProperty(MessageEvent.prototype, "data", {
    ...messageData,
    get(this: MessageEvent) {
      const startedAt = performance.now();
      const data: unknown = messageData.get!.call(this);
      keep("unpacking a worker's answer", startedAt);
      return data;
    },
  });
}

/** Everything done for the pictures since the page was opened. */
export const readPictureSpans = (page: Page): Promise<PictureSpan[]> =>
  page.evaluate(() => (window as unknown as RecorderWindow).pictureSpans);

/** The longest and all of each thing done since then, the longest first. */
export function describeCauses(spans: readonly PictureSpan[]): string {
  const causes = new Map<string, { longest: number; total: number; count: number }>();
  for (const { name, milliseconds, isWaitedFor } of spans) {
    const label = isWaitedFor ? `${name} (waited for)` : name;
    const cause = causes.get(label) ?? { longest: 0, total: 0, count: 0 };
    cause.longest = Math.max(cause.longest, milliseconds);
    cause.total += milliseconds;
    cause.count += 1;
    causes.set(label, cause);
  }
  return [...causes]
    .sort(([, first], [, second]) => second.longest - first.longest)
    .map(
      ([label, { longest, total, count }]) =>
        `${label} ${longest.toFixed(0)} ms at most, ${total.toFixed(0)} ms in ${count}`,
    )
    .join("; ");
}

/** Each long task of the round, with what was done for the pictures in it. */
export function describeTasks({ longTasks }: TypingRound, spans: readonly PictureSpan[]): string[] {
  return longTasks.map((task) => {
    const taskEnd = task.startedAt + task.milliseconds;
    const parts = spans.flatMap(({ name, startedAt, milliseconds, isWaitedFor }) => {
      const shared =
        Math.min(taskEnd, startedAt + milliseconds) - Math.max(task.startedAt, startedAt);
      return shared >= 1 ? [`${name}${isWaitedFor ? "?" : ""} ${shared.toFixed(0)}`] : [];
    });
    return `${task.milliseconds} ms at ${task.startedAt}: ${parts.join(", ") || "nothing of the pictures"}`;
  });
}

/**
 * Every task over 40 ms of the page's main thread in the traced round, with what the browser did in it
 * that takes the most time. It names what the page's own timings cannot see, such as the browser
 * taking apart what nobody needs any more.
 */
export function describeTracedTasks(events: readonly TraceEvent[]): string[] {
  const start = events.find(({ name }) => name === "round starts");
  const end = events.find(({ name }) => name === "round ends");
  if (!start || !end) {
    return ["the trace has no whole round"];
  }
  const onPage = events.filter(
    ({ ph, pid, tid, ts, dur }) =>
      ph === "X" &&
      dur !== undefined &&
      pid === start.pid &&
      tid === start.tid &&
      ts >= start.ts &&
      ts <= end.ts,
  );
  return onPage
    .filter(({ name, dur }) => name === "RunTask" && dur! > 40_000)
    .map((task) => {
      const scripts = onPage
        .filter(
          ({ name, ts, dur, args }) =>
            args?.data?.url !== undefined &&
            name === "FunctionCall" &&
            dur! > 5000 &&
            ts >= task.ts &&
            ts < task.ts + task.dur!,
        )
        .map(
          ({ dur, args }) =>
            `${args!.data!.functionName} ${args!.data!.url!.split("/").at(-1)}:${args!.data!.columnNumber} ${(dur! / 1000).toFixed(0)} ms`,
        );
      return `${((task.ts - start.ts) / 1_000_000).toFixed(1)} s: ${workInTask(onPage, task).join(", ")}; scripts: ${scripts.join(", ") || "none"}`;
    });
}
