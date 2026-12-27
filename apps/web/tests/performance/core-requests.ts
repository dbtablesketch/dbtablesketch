// Requests to the app's own core worker, as the editor sends them, timed in the page. The page needs
// `installCoreRequests` as an init script before it opens.
import type { Page } from "@playwright/test";

export type TimedAnswer = { result: Record<string, unknown>; milliseconds: number };
type AskCore = (type: string, payload: object) => Promise<TimedAnswer>;

/** Keeps the page's core worker and puts `window.askCore`, which sends it a request and times it. */
export function installCoreRequests() {
  const PageWorker = window.Worker;
  let coreWorker: Worker | null = null;
  window.Worker = new Proxy(PageWorker, {
    construct(target, workerArguments: [string | URL, WorkerOptions?]) {
      const worker = new target(...workerArguments);
      if (workerArguments[1]?.name === "dbtablesketch-core") {
        coreWorker = worker;
      }
      return worker;
    },
  });
  // Far above the ids the app's own requests use.
  let nextRequestId = 1_000_000_000;
  const askCore: AskCore = (type, payload) =>
    new Promise((resolve, reject) => {
      const worker = coreWorker;
      if (!worker) {
        reject(new Error("The page has no core worker"));
        return;
      }
      const id = nextRequestId++;
      const hear = (event: MessageEvent) => {
        const message = event.data as {
          id?: number;
          ok?: boolean;
          result?: Record<string, unknown>;
          error?: { message: string };
        };
        if (message.id !== id) {
          return;
        }
        const milliseconds = performance.now() - sentAt;
        worker.removeEventListener("message", hear);
        if (message.ok && message.result) {
          resolve({ result: message.result, milliseconds });
        } else {
          reject(new Error(message.error?.message));
        }
      };
      worker.addEventListener("message", hear);
      const sentAt = performance.now();
      worker.postMessage({ v: 1, id, type, payload });
    });
  (window as unknown as { askCore: AskCore }).askCore = askCore;
}

/** Sends the core worker of the page a request, timed in the page until its answer. */
export function askCore(page: Page, type: string, payload: object): Promise<TimedAnswer> {
  return page.evaluate(
    ({ requestType, requestPayload }) =>
      (window as unknown as { askCore: AskCore }).askCore(requestType, requestPayload),
    { requestType: type, requestPayload: payload },
  );
}
