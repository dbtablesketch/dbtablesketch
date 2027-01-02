// The page's side of the diagram's PDF: what it gives the worker, and what comes back (EX-15).
import type { TableRender } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { downloadPdfMessages } from "#lib/i18n/download-pdf-messages.ts";

import { printColors } from "../canvas-ui/image-export/image-colors.ts";
import type { PdfWorkerAnswer } from "../docs/pdf/ask-pdf-worker.ts";
import { writeDiagramPdfFile } from "./diagram-pdf-file.ts";
import type { DiagramPdfRequest } from "./diagram-pdf-worker.ts";
import { everyKindOfObject } from "./every-kind-of-object.ts";
import type { DiagramPdfOptions } from "./write-diagram-pdf.ts";

class FakeWorker {
  static latest: FakeWorker;
  requests: DiagramPdfRequest[] = [];
  isStopped = false;
  onmessage: ((event: { data: PdfWorkerAnswer }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    FakeWorker.latest = this;
  }

  postMessage(request: DiagramPdfRequest) {
    this.requests.push(structuredClone(request));
  }

  terminate() {
    this.isStopped = true;
  }
}

const options: DiagramPdfOptions = {
  style: "onlineDocs",
  background: "style",
  notation: "crows_foot",
  gridStyle: "lines",
  colors: printColors,
  pageSize: "a3",
  title: "Online shop",
};

const isAsked = () =>
  vi.waitFor(() => expect(FakeWorker.latest.requests.at(-1)).toEqual({ kind: "write" }));

beforeEach(() => vi.stubGlobal("Worker", FakeWorker));
afterEach(() => vi.unstubAllGlobals());

test("EX-15.5 what is drawn is handed over in steps, and the file comes back", async () => {
  const table = everyKindOfObject.find((object): object is TableRender => object.kind === "table")!;
  const render = Array.from({ length: 250 }, (_, position) => ({
    ...table,
    id: `table-${position}`,
  }));
  const writing = writeDiagramPdfFile(render, options);
  await isAsked();
  const worker = FakeWorker.latest;
  expect(worker.requests[0]).toEqual({ kind: "start", options });
  const steps = worker.requests.flatMap((request) =>
    request.kind === "objects" ? [request.objects] : [],
  );
  expect(steps.map((objects) => objects.length)).toEqual([100, 100, 50]);
  expect(steps.flat()).toEqual(render);

  const file = new Blob(["%PDF-"], { type: "application/pdf" });
  worker.onmessage?.({ data: { kind: "written", file, missingCharacters: [] } });
  expect(await writing).toEqual({ file, missingCharactersNote: null });
  expect(worker.isStopped).toBe(true);
});

test("EX-15.3 characters that no font has are named to the person", async () => {
  const writing = writeDiagramPdfFile(everyKindOfObject, options);
  await isAsked();
  const file = new Blob(["%PDF-"], { type: "application/pdf" });
  FakeWorker.latest.onmessage?.({ data: { kind: "written", file, missingCharacters: ["漢"] } });
  expect((await writing).missingCharactersNote).toContain("U+6F22");
});

test("EX-15.5 a worker that fails is said, and stopped", async () => {
  for (const fail of [
    (worker: FakeWorker) => worker.onmessage?.({ data: { kind: "failed" } }),
    (worker: FakeWorker) => worker.onerror?.(),
  ]) {
    const writing = writeDiagramPdfFile(everyKindOfObject, options);
    await isAsked();
    fail(FakeWorker.latest);
    await expect(writing).rejects.toThrow(downloadPdfMessages.couldNotWrite);
    expect(FakeWorker.latest.isStopped).toBe(true);
  }
});
