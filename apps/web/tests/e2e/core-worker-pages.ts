// The core's worker in a page, and a crash of it (CR-02.4), reached through Playwright.
import { expect, type Page, type Worker } from "@playwright/test";

/**
 * Whether a worker is the core, by the name the app gives it: once the app has kept the workers'
 * scripts (PG-10.2) the core and its import worker both start from a Blob URL, and Firefox lists them
 * in any order.
 */
function isCoreWorker(worker: Worker): Promise<boolean> {
  return worker.evaluate(() => self.name === "dbtablesketch-core");
}

/** The editor's core worker; `other` skips a worker that crashed before. */
export async function coreWorkerOf(page: Page, other?: Worker): Promise<Worker> {
  let coreWorker: Worker | undefined;
  await expect(async () => {
    coreWorker = undefined;
    for (const worker of page.workers()) {
      if (worker !== other && (await isCoreWorker(worker))) {
        coreWorker = worker;
        break;
      }
    }
    expect(coreWorker).toBeDefined();
  }).toPass();
  return coreWorker!;
}

/** Throws an uncaught error inside a worker, which the page's Worker reports as `error`. */
export async function crashWorker(worker: Worker): Promise<void> {
  await worker.evaluate(() => {
    setTimeout(() => {
      throw new Error("test crash");
    }, 0);
  });
}

/** Crashes the editor's core worker, and returns it. */
export async function crashCore(page: Page, other?: Worker): Promise<Worker> {
  const coreWorker = await coreWorkerOf(page, other);
  await crashWorker(coreWorker);
  return coreWorker;
}
