// Writes the diagram's PDF away from the page (EX-15.5). It is given the options first, then what is
// drawn in steps, and answers with the file.
import type { RenderData } from "@dbtablesketch/core-protocol";

import { fetchFont } from "../docs/pdf/fetch-font.ts";
import type { PdfWorkerAnswer } from "../docs/pdf/ask-pdf-worker.ts";
import { writeDiagramPdf, type DiagramPdfOptions } from "./write-diagram-pdf.ts";

export type DiagramPdfRequest =
  | { kind: "start"; options: DiagramPdfOptions }
  | { kind: "objects"; objects: readonly RenderData[] }
  | { kind: "write" };

const answer = (message: PdfWorkerAnswer) => self.postMessage(message);

let options: DiagramPdfOptions | null = null;
const render: RenderData[] = [];

self.onmessage = async ({ data: request }: MessageEvent<DiagramPdfRequest>) => {
  if (request.kind === "start") {
    ({ options } = request);
  } else if (request.kind === "objects") {
    render.push(...request.objects);
  } else if (options !== null) {
    try {
      const written = await writeDiagramPdf(render, options, fetchFont);
      answer(written === null ? { kind: "failed" } : { kind: "written", ...written });
    } catch (error) {
      console.error(error);
      answer({ kind: "failed" });
    }
  }
};
