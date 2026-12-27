// Writes the data dictionary's PDF away from the page (DC-05.5). It is given the content first
// without its tables, then the tables in steps, and answers with its progress and the file.
import type { DocsTable } from "../docs-description.ts";
import type { DataDictionaryContent } from "./data-dictionary-content.ts";
import { fetchFont } from "./fetch-font.ts";
import type { PdfWorkerAnswer } from "./ask-pdf-worker.ts";
import { writeDataDictionary, type DataDictionaryProgress } from "./write-data-dictionary.ts";

export type DataDictionaryRequest =
  | { kind: "start"; content: Omit<DataDictionaryContent, "tables"> }
  | { kind: "tables"; tables: readonly DocsTable[] }
  | { kind: "write" };

export type DataDictionaryProgressAnswer = { kind: "progress" } & DataDictionaryProgress;
export type DataDictionaryAnswer = DataDictionaryProgressAnswer | PdfWorkerAnswer;

/** Every how many tables the page hears of it. */
const tablesPerProgress = 10;

const answer = (message: DataDictionaryAnswer) => self.postMessage(message);

let content: Omit<DataDictionaryContent, "tables"> | null = null;
const tables: DocsTable[] = [];

self.onmessage = async ({ data: request }: MessageEvent<DataDictionaryRequest>) => {
  if (request.kind === "start") {
    ({ content } = request);
  } else if (request.kind === "tables") {
    tables.push(...request.tables);
  } else if (content !== null) {
    try {
      const written = await writeDataDictionary({ ...content, tables }, fetchFont, (progress) => {
        if (progress.writtenTables % tablesPerProgress === 0) {
          answer({ kind: "progress", ...progress });
        }
      });
      answer({ kind: "written", ...written });
    } catch (error) {
      console.error(error);
      answer({ kind: "failed" });
    }
  }
};
