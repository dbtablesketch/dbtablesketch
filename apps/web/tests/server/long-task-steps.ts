// How long the main thread of a page was busy at a time, for the tests of what may not make it wait.
import type { Page } from "@playwright/test";

type LongFrame = { duration: number; description: string };
type PageWithLongTasks = {
  longTasks: number[];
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
      report.longTasks.push(...entries.getEntries().map(({ duration }) => Math.round(duration)));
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
        // The steps of a test run in the page too, and the browser names no script for them.
        const named = entry.scripts.reduce((sum, script) => sum + script.duration, 0);
        const unnamed = Math.max(0, entry.duration - layout - named);
        report.longFrames.push({
          duration: entry.duration,
          description: `frame of ${round(entry.duration)} ms, from its style and layout on ${round(layout)}, in no script of the page ${round(unnamed)}: ${scripts.join("; ")}`,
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
    const { longTasks } = report;
    report.longTasks = [];
    report.longFramesTaken = report.longFrames;
    report.longFrames = [];
    return longTasks;
  });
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
