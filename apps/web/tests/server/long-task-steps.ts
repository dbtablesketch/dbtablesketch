// How long the main thread of a page was busy at a time, for the tests of what may not make it wait.
import type { Page } from "@playwright/test";

type PageWithLongTasks = { longTasks: number[] };

/** Notes how long each long task of the page took. Call it before the page is opened. */
export async function recordLongTasks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const report = window as unknown as PageWithLongTasks;
    report.longTasks = [];
    new PerformanceObserver((entries) => {
      report.longTasks.push(...entries.getEntries().map(({ duration }) => Math.round(duration)));
    }).observe({ type: "longtask" });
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
    return longTasks;
  });
}
