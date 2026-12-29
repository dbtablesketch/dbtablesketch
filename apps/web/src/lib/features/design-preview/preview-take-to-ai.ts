// What the design preview's Take to your AI reads (AI-10): a core of its own writes the text of the
// preview's diagram as it is now, the same text the editor gets.
import { writeDiagramFile } from "@dbtablesketch/file-format";

import {
  schemaWithIds,
  type AnswerPorts,
  type SelectionToTake,
  type TakeToAiSource,
} from "#lib/features/take-to-ai/take-to-ai-source.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";
import type { PreviewReview } from "./preview-changes.ts";
import { previewDocument } from "./preview-code-document.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { documentGroupId } from "./preview-document.ts";

export function createPreviewTakeToAiSource(
  diagram: PreviewDiagram,
  startSession: () => Promise<CoreSession>,
): TakeToAiSource {
  return {
    get dialect() {
      return diagram.dialect;
    },
    readSchema: async (scope) => {
      const text = writeDiagramFile(previewDocument(diagram));
      const session = await startSession();
      try {
        await session.open(new TextEncoder().encode(text).buffer as ArrayBuffer, "dbtablesketch");
        return await schemaWithIds(session, scope);
      } finally {
        session.close();
      }
    },
  };
}

type PreviewAnswerOptions = {
  diagram: PreviewDiagram;
  startSession: () => Promise<CoreSession>;
  gridStep: () => number | null;
  dialog: { open: () => Promise<void>; close: () => void };
  /** Shows the review over the preview until its `onEnd` is called. */
  showReview: (review: PreviewReview) => void;
  openImport: (text: string) => void;
};

/** Where an answer pasted into the preview's dialog goes. */
export function createPreviewAnswerPorts({
  diagram,
  startSession,
  gridStep,
  dialog,
  showReview,
  openImport,
}: PreviewAnswerOptions): AnswerPorts {
  return {
    readDiagram: async () => previewDocument(diagram),
    review: async ({ title, operations, undoLabel }) => {
      const { refusedChanges, reviewPreviewChanges } = await import("./preview-changes.ts");
      let reviewed: PreviewReview["reviewed"];
      try {
        const patch = { operations, givesIds: true };
        reviewed = await reviewPreviewChanges(diagram, patch, startSession, gridStep());
      } catch (error) {
        return refusedChanges(error);
      }
      dialog.close();
      const outcome = await new Promise<"applied" | "closed">((resolve) =>
        showReview({ title, undoLabel, reviewed, onEnd: resolve }),
      );
      if (outcome === "closed") {
        void dialog.open();
      }
      return { outcome };
    },
    openImport: (text) => {
      dialog.close();
      openImport(text);
      return true;
    },
  };
}

/** The preview's selected tables, or its one selected group or note. */
export function previewSelectionToTake(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
): SelectionToTake {
  const { selection, selectedTableIds } = editor;
  if (selection?.kind === "group") {
    return {
      ids: [documentGroupId(diagram.tables, selection.id)],
      tableCount: diagram.tables.filter((table) => table.groupId === selection.id).length,
      groupCount: 1,
      noteCount: 0,
    };
  }
  if (selection?.kind === "note") {
    return { ids: [selection.id], tableCount: 0, groupCount: 0, noteCount: 1 };
  }
  return {
    ids: selectedTableIds,
    tableCount: selectedTableIds.length,
    groupCount: 0,
    noteCount: 0,
  };
}
