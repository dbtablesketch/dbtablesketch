// The core's worker in a page, and a crash of it (CR-02.4), reached through Playwright.
import { expect, type Page, type Worker } from "@playwright/test";

type WorkerName = "dbtablesketch-core" | "dbtablesketch-import";

/**
 * A worker of the page by the name the app gives it: once the app has kept the workers' scripts
 * (PG-10.2) the core and its import worker both start from a Blob URL, and Firefox lists them in any
 * order. `other` skips a worker that crashed before.
 */
async function workerNamed(page: Page, name: WorkerName, other?: Worker): Promise<Worker> {
  let namedWorker: Worker | undefined;
  await expect(async () => {
    namedWorker = undefined;
    for (const worker of page.workers()) {
      if (worker !== other && (await worker.evaluate(() => self.name)) === name) {
        namedWorker = worker;
        break;
      }
    }
    expect(namedWorker).toBeDefined();
  }).toPass();
  return namedWorker!;
}

/** The editor's core worker; `other` skips a worker that crashed before. */
export const coreWorkerOf = (page: Page, other?: Worker): Promise<Worker> =>
  workerNamed(page, "dbtablesketch-core", other);

type TimeLimitWindow = { importTimeLimitForTests?: number };

/**
 * Lets the next import or export run far past its time limit (CR-04.8): the limit is 1 ms, and the
 * import worker stands still for 3 seconds once it has said that a slice starts. The limit alone is not
 * enough: a page that is busy for a moment hears that the work began and that it ended at once, and its
 * timer never runs. The worker that takes the stopped one's place is as quick as ever.
 */
export async function letImportWorkerRunPastItsLimit(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as TimeLimitWindow).importTimeLimitForTests = 1;
  });
  const importWorker = await workerNamed(page, "dbtablesketch-import");
  await importWorker.evaluate(() => {
    const workerScope = self as unknown as { postMessage: (message: unknown) => void };
    const postMessage = workerScope.postMessage.bind(self);
    workerScope.postMessage = (message) => {
      postMessage(message);
      if ((message as { kind?: unknown } | null)?.kind === "slice-starts") {
        const end = performance.now() + 3_000;
        while (performance.now() < end) {
          // Nothing else runs in the worker, as in a call that never returns.
        }
      }
    };
  });
}

/** Gives imports and exports the app's own time limit again. */
export async function useOwnTimeLimitAgain(page: Page): Promise<void> {
  await page.evaluate(() => {
    delete (window as unknown as TimeLimitWindow).importTimeLimitForTests;
  });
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
