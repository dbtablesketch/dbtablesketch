// What a worker that writes a PDF answers with, and the page's side of asking one (DC-05.5, EX-15.5).
import { downloadPdfMessages } from "#lib/i18n/download-pdf-messages.ts";
import { nextTask } from "#lib/state/next-task.ts";

export type WrittenPdf = {
  file: Blob;
  /** Characters no embedded font has: drawn as a box. */
  missingCharacters: readonly string[];
};

export type PdfWorkerAnswer = ({ kind: "written" } & WrittenPdf) | { kind: "failed" };

export type PdfWorkerOptions<Progress> = {
  onProgress?: (progress: Progress) => void;
  /** Cancel: the worker stops at once, and the promise is rejected with the signal's reason. */
  signal?: AbortSignal;
};

/**
 * Hands `requests` to a new worker, a task for each so a large diagram never holds the page up
 * (CR-02.2's rule), and stops the worker when it has answered or failed.
 */
export async function writePdfInWorker<Request, Progress extends { kind: "progress" }>(
  worker: Worker,
  requests: Iterable<Request>,
  { onProgress, signal }: PdfWorkerOptions<Progress> = {},
): Promise<WrittenPdf> {
  let cancel = () => {};
  let isOver = false;
  try {
    const written = new Promise<WrittenPdf>((resolve, reject) => {
      const fail = () => reject(new Error(downloadPdfMessages.couldNotWrite));
      cancel = () => reject(signal?.reason);
      signal?.addEventListener("abort", cancel);
      worker.onerror = fail;
      worker.onmessage = ({ data: answer }: MessageEvent<PdfWorkerAnswer | Progress>) => {
        if (answer.kind === "written") {
          resolve({ file: answer.file, missingCharacters: answer.missingCharacters });
        } else if (answer.kind === "failed") {
          fail();
        } else {
          onProgress?.(answer);
        }
      };
    });
    const handOver = async () => {
      for (const request of requests) {
        if (isOver) {
          break;
        }
        worker.postMessage(request);
        await nextTask();
      }
      return written;
    };
    // A Cancel or a failure while the parts are handed over ends it there too.
    return await Promise.race([written, handOver()]);
  } finally {
    isOver = true;
    signal?.removeEventListener("abort", cancel);
    worker.terminate();
  }
}
