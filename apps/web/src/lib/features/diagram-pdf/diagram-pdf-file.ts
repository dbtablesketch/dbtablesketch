// The page's side of the diagram's PDF (EX-15): what is drawn goes to the worker that writes it.
// This module and what it imports load only when a PDF is asked for (EX-15.5).
import type { RenderData } from "@dbtablesketch/core-protocol";

import { missingCharactersText } from "../docs/pdf/missing-characters.ts";
import { writePdfInWorker } from "../docs/pdf/ask-pdf-worker.ts";
import type { DiagramPdfRequest } from "./diagram-pdf-worker.ts";
import type { DiagramPdfOptions } from "./write-diagram-pdf.ts";

/** Tables, lines, groups and notes handed over in one step. */
const objectsPerStep = 100;

export type DiagramPdfFile = {
  file: Blob;
  /** What to tell the person about characters the fonts lack; null when they have them all. */
  missingCharactersNote: string | null;
};

function* requestsFor(
  render: readonly RenderData[],
  options: DiagramPdfOptions,
): Generator<DiagramPdfRequest> {
  yield { kind: "start", options };
  for (let first = 0; first < render.length; first += objectsPerStep) {
    yield { kind: "objects", objects: render.slice(first, first + objectsPerStep) };
  }
  yield { kind: "write" };
}

export async function writeDiagramPdfFile(
  render: readonly RenderData[],
  options: DiagramPdfOptions,
): Promise<DiagramPdfFile> {
  const worker = new Worker(new URL("./diagram-pdf-worker.ts", import.meta.url), {
    type: "module",
  });
  const { file, missingCharacters } = await writePdfInWorker(worker, requestsFor(render, options));
  return { file, missingCharactersNote: missingCharactersText(missingCharacters) };
}
