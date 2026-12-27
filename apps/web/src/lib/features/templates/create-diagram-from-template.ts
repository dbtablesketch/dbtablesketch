// A diagram of one's own from a template (TP-01.2): the template's document under a new id and
// with today's times, handed to whoever saves it, the browser's storage or the server (D3 of the
// start-page-templates plan). Choosing a template again makes another diagram; the first stays.
import { newObjectId } from "#lib/core";
import { StorageError, type DiagramSummary } from "#lib/storage/storage-adapter.ts";

import type { DiagramTemplate } from "./diagram-templates.ts";

type DiagramFromTemplateOptions = {
  template: Pick<DiagramTemplate, "loadDocument">;
  /** Saves the new diagram; its error passes through, and no diagram is opened then. */
  save: (diagramId: string, bytes: ArrayBuffer, summary: DiagramSummary) => Promise<void>;
  /** The current time as ISO 8601, for the document's times and the saved time. */
  now: () => string;
};

/** Makes and saves the diagram; returns its id, for the editor to open. */
export async function createDiagramFromTemplate(
  options: DiagramFromTemplateOptions,
): Promise<string> {
  // The file format is loaded with the first template, as the start page does without it (PF-03.1).
  const [text, { readDiagramFile, writeDiagramFile }] = await Promise.all([
    options.template.loadDocument(),
    import("@dbtablesketch/file-format"),
  ]);
  const read = readDiagramFile(text);
  if (!read.ok) {
    throw new StorageError("failed", read.problem.message);
  }
  const diagramId = newObjectId();
  const createdAt = options.now();
  const diagram = {
    ...read.diagram,
    id: diagramId,
    meta: { ...read.diagram.meta, created_at: createdAt, updated_at: createdAt },
  };
  const bytes = new TextEncoder().encode(writeDiagramFile(diagram)).buffer as ArrayBuffer;
  await options.save(diagramId, bytes, {
    id: diagramId,
    name: diagram.name,
    dialect: diagram.dialect,
    tableCount: diagram.schema.tables.length,
    savedAt: createdAt,
  });
  return diagramId;
}
