// The page's side of the data dictionary's PDF (DC-05): its content goes to the worker that writes
// it. This module and what it imports load only when a PDF is asked for (DC-05.4).
import type { DocsDescription } from "../docs-description.ts";
import { dataDictionaryContent, type DataDictionaryContent } from "./data-dictionary-content.ts";
import type {
  DataDictionaryProgressAnswer,
  DataDictionaryRequest,
} from "./data-dictionary-worker.ts";
import { writePdfInWorker, type WrittenPdf } from "./ask-pdf-worker.ts";
import type { DataDictionaryProgress } from "./write-data-dictionary.ts";

/** Tables handed over in one step. */
const tablesPerStep = 100;

export type DataDictionaryOptions = {
  onProgress?: (progress: DataDictionaryProgress) => void;
  /** Cancel: the worker stops at once, and the promise is rejected with the signal's reason. */
  signal?: AbortSignal;
  /** The day the cover says; now when left out. */
  exportedAt?: Date;
};

function* requestsFor({
  tables,
  ...content
}: DataDictionaryContent): Generator<DataDictionaryRequest> {
  yield { kind: "start", content };
  for (let first = 0; first < tables.length; first += tablesPerStep) {
    yield { kind: "tables", tables: tables.slice(first, first + tablesPerStep) };
  }
  yield { kind: "write" };
}

/**
 * Writes the PDF of what `description` says: for some of the tables, describe the document of
 * `documentInScope`.
 */
export async function writeDataDictionaryFile(
  description: DocsDescription,
  { onProgress, signal, exportedAt = new Date() }: DataDictionaryOptions = {},
): Promise<WrittenPdf> {
  signal?.throwIfAborted();
  const requests = requestsFor(dataDictionaryContent(description, exportedAt));
  const worker = new Worker(new URL("./data-dictionary-worker.ts", import.meta.url), {
    type: "module",
  });
  return writePdfInWorker(worker, requests, {
    onProgress: ({ writtenTables, tableCount }: DataDictionaryProgressAnswer) =>
      onProgress?.({ writtenTables, tableCount }),
    signal,
  });
}
