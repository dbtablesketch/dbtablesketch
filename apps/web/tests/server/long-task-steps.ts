// How long the main thread of a page was busy at a time, for the tests of what may not make it wait.
import type { Page } from "@playwright/test";

/**
 * How long a task may be where no work shall be felt. Linux measures it, on every pull request too. The
 * machines that CI has for the other systems are shared and run two browsers at once, and the same page has
 * no long task there in one run and some of 100 ms in the next, so they only find what is far off.
 */
export const longestTaskMilliseconds = process.platform === "linux" ? 50 : 200;

/** When a long task began, in the page's own time, and how long it took. */
type LongTaskSpan = { startTime: number; duration: number };
type LongFrame = { duration: number; description: string };
type PageWithLongTasks = {
  longTasks: LongTaskSpan[];
  longTasksTaken: LongTaskSpan[];
  longFrames: LongFrame[];
  longFramesTaken: LongFrame[];
};
/** What Chromium tells of a long frame, which the types do not have yet. */
type LongFrameEntry = PerformanceEntry & {
  styleAndLayoutStart: number;
  scripts: {
    duration: number;
    forcedStyleAndLayoutDuration: number;
    invoker: string;
    sourceFunctionName: string;
    sourceURL: string;
  }[];
};

/** Notes how long each long task of the page took. Call it before the page is opened. */
export async function recordLongTasks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const report = window as unknown as PageWithLongTasks;
    report.longTasks = [];
    new PerformanceObserver((entries) => {
      report.longTasks.push(
        ...entries.getEntries().map(({ startTime, duration }) => ({ startTime, duration })),
      );
    }).observe({ type: "longtask" });
    report.longFrames = [];
    const round = Math.round;
    new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries() as LongFrameEntry[]) {
        const end = entry.startTime + entry.duration;
        const layout = entry.styleAndLayoutStart === 0 ? 0 : end - entry.styleAndLayoutStart;
        const scripts = entry.scripts.map(
          (script) =>
            `${round(script.duration)} ms ${script.invoker} ${script.sourceFunctionName} ` +
            `${script.sourceURL.split("/").at(-1)} (layout ${round(script.forcedStyleAndLayoutDuration)})`,
        );
        // The browser names no script under 5 ms, and none of a test's own steps.
        const named = entry.scripts.reduce((sum, script) => sum + script.duration, 0);
        const unnamed = Math.max(0, entry.duration - layout - named);
        report.longFrames.push({
          duration: entry.duration,
          description: `frame of ${round(entry.duration)} ms, from its style and layout on ${round(layout)}, in nothing named ${round(unnamed)}: ${scripts.join("; ")}`,
        });
      }
    }).observe({ type: "long-animation-frame" });
  });
}

/** The milliseconds of each long task since the last time this was asked. */
export async function takeLongTasks(page: Page): Promise<number[]> {
  // Tasks are told a moment after they end.
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const report = window as unknown as PageWithLongTasks;
    report.longTasksTaken = report.longTasks;
    report.longTasks = [];
    report.longFramesTaken = report.longFrames;
    report.longFrames = [];
    return report.longTasksTaken.map(({ duration }) => Math.round(duration));
  });
}

/** When each of the long tasks that were taken last began, for a trace of the same time. */
export function longTaskSpansTaken(page: Page): Promise<LongTaskSpan[]> {
  return page.evaluate(() => (window as unknown as PageWithLongTasks).longTasksTaken);
}

/** What the frames of the long tasks that were taken last were busy with, the longest first. */
export async function describeLongFrames(page: Page): Promise<string[]> {
  const frames = await page.evaluate(
    () => (window as unknown as PageWithLongTasks).longFramesTaken,
  );
  return frames
    .toSorted((one, other) => other.duration - one.duration)
    .map(({ description }) => description);
}
