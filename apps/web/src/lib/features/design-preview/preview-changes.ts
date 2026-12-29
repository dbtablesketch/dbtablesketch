// The changes the design preview reviews (`?show=changes`): a patch for the online shop that adds,
// changes and removes something of most kinds and moves a table. A core tries it on the preview's
// own diagram, so what the review shows is what the core answers.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";

import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { previewChanges } from "./preview-change-operations.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewDiagramBytes } from "./preview-import-source.ts";
import { previewObjectsFromDocument } from "./preview-objects.ts";

/** The preview's diagram as it is now, and what the core says the changes do to it. */
export async function reviewPreviewChanges(
  diagram: PreviewDiagram,
  startSession: () => Promise<CoreSession>,
  gridStep: number | null,
): Promise<ReviewedPatch> {
  const base = previewDiagramBytes(diagram);
  const session = await startSession();
  try {
    await session.open(base, "dbtablesketch");
    return {
      base,
      answer: await session.reviewPatch({ ops: previewChanges, snap_step: gridStep }),
    };
  } finally {
    session.close();
  }
}

/** Makes the reviewed changes on the preview as one undo step. */
export function applyPreviewChanges(
  diagram: PreviewDiagram,
  { answer }: ReviewedPatch,
  undoLabel: string,
): void {
  const read = readDiagramFile(answer.bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  diagram.applyCode(
    previewObjectsFromDocument(read.diagram, allObjectIds(read.diagram)),
    undoLabel,
  );
}

function allObjectIds({ schema }: Diagram): string[] {
  return [
    ...schema.schemas,
    ...schema.enums,
    ...schema.tables,
    ...schema.relationships,
    ...schema.groups,
    ...schema.notes,
  ].map(({ id }) => id);
}
