// Times a PDF the page has written (DC-05.5, EX-15.5; the budgets in performance-budgets.json,
// PF-03.2): in the page's clock from the click on its button to the written file, the loading of
// the writer and its fonts included, with every main-thread task over 50 ms kept. It may be
// measured once more, on a fresh page, when it misses.
import { readFileSync, statSync } from "node:fs";

import { expect, type Browser, type Locator, type Page, type TestInfo } from "@playwright/test";

export type PdfBudget = {
  tableCount: number;
  milliseconds: number;
  longestTaskMilliseconds: number;
  attempts: number;
};

type PdfRecorder = { clickedAt: number; writtenAt: number; longTasks: number[] };
type RecorderWindow = { pdfRecorder: PdfRecorder };
type PdfMeasurement = { milliseconds: number; longTasks: number[]; fileBytes: number };

/** The budget of the data dictionary (`pdf`) or of the diagram (`diagramPdf`). */
export function readPdfBudget(name: "pdf" | "diagramPdf"): PdfBudget {
  const budgets = JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as Record<typeof name, PdfBudget>;
  return budgets[name];
}

/** Keeps when the last click was, when the PDF is there, and the long tasks from that click on. */
function installRecorder() {
  const recorder: PdfRecorder = { clickedAt: 0, writtenAt: 0, longTasks: [] };
  (window as unknown as RecorderWindow).pdfRecorder = recorder;
  window.addEventListener(
    "click",
    ({ isTrusted }) => {
      // The app hands the file over by clicking a link itself, which is not the person's click.
      if (isTrusted) {
        recorder.clickedAt = performance.now();
        recorder.longTasks = [];
      }
    },
    { capture: true },
  );
  const createObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (file: Blob | MediaSource) => {
    if ((file as Blob).type === "application/pdf") {
      recorder.writtenAt = performance.now();
    }
    return createObjectURL(file);
  };
  new PerformanceObserver((list) => {
    for (const { startTime, duration } of list.getEntries()) {
      if (recorder.clickedAt > 0 && startTime + duration > recorder.clickedAt) {
        recorder.longTasks.push(duration);
      }
    }
  }).observe({ type: "longtask" });
}

async function measurePdf(
  page: Page,
  openDownload: (page: Page) => Promise<Locator>,
): Promise<PdfMeasurement> {
  await page.addInitScript(installRecorder);
  const downloadButton = await openDownload(page);
  const downloadPromise = page.waitForEvent("download");
  await downloadButton.click();
  const download = await downloadPromise;
  // Tasks are told a moment after they end.
  await page.waitForTimeout(300);
  const { clickedAt, writtenAt, longTasks } = await page.evaluate(
    () => (window as unknown as RecorderWindow).pdfRecorder,
  );
  expect(clickedAt).toBeGreaterThan(0);
  expect(writtenAt).toBeGreaterThan(clickedAt);
  return {
    milliseconds: writtenAt - clickedAt,
    longTasks,
    fileBytes: statSync(await download.path()).size,
  };
}

const longestTask = ({ longTasks }: PdfMeasurement) => Math.max(0, ...longTasks);

/**
 * Measures the PDF against its budget. `openDownload` opens the diagram on a fresh page and answers
 * with the button that writes the file, once the app has loaded; `subject` names the file.
 */
export async function expectPdfWithinBudget(
  browser: Browser,
  testInfo: TestInfo,
  budget: PdfBudget,
  subject: string,
  openDownload: (page: Page) => Promise<Locator>,
): Promise<void> {
  const isWithinBudget = (measurement: PdfMeasurement) =>
    measurement.milliseconds <= budget.milliseconds &&
    longestTask(measurement) <= budget.longestTaskMilliseconds;
  const attempts: PdfMeasurement[] = [];
  while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
    // A fresh context each attempt, so the writer and its fonts load again.
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      viewport: testInfo.project.use.viewport,
      storageState: testInfo.project.use.storageState,
    });
    try {
      attempts.push(await measurePdf(await context.newPage(), openDownload));
    } finally {
      await context.close();
    }
  }
  const line = `${subject}: ${attempts
    .map(
      ({ milliseconds, longTasks, fileBytes }) =>
        `${milliseconds.toFixed(0)} ms, ${fileBytes} bytes, long tasks ${longTasks.map((task) => task.toFixed(0)).join(", ") || "none"}`,
    )
    .join("; then ")}`;
  console.log(line);
  await testInfo.attach("pdf-speed", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  const last = attempts.at(-1)!;
  expect(last.milliseconds, line).toBeLessThanOrEqual(budget.milliseconds);
  expect(longestTask(last), line).toBeLessThanOrEqual(budget.longestTaskMilliseconds);
}
