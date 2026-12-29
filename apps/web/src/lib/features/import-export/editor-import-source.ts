// The real editor's import source (IM-01 to IM-04, D12 of the core-handoff plan): the editor's
// own core session reads the input against the open diagram, keeps the reading until it is
// applied or discarded, and applies it as one undo step (IM-03.3). Changes a chat answered with
// (AL-01.4) are read as the diagram they make; a diagram without objects takes them as a link's.
import type { Operation } from "@dbtablesketch/core-protocol";

import type {
  ImportReading,
  ImportSource,
} from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import { loadPatchAsFile } from "#lib/features/diagram-links/load-diagram-links.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import { snapStep, type LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import { patchTextOf } from "./patch-input.ts";

type EditorImportOptions = {
  session: CoreSession;
  layout: Pick<LayoutState, "gridStep">;
  index: Pick<DiagramIndex, "bounds">;
  viewport: Pick<ViewportState, "fitTo">;
  /** Starts a short core session, in which changes are tried on a diagram of their own. */
  startSession: () => Promise<CoreSession>;
};

/** Changes to make on the open diagram as a link's, and how many tables they bring. */
type WholePatch = { operations: Operation[]; tableTotal: number };

/** Whether the open diagram has any object: `patch.apply` takes only one without. */
async function hasObjects(session: CoreSession): Promise<boolean> {
  const { tables, groups, notes } = await session.summary();
  if (tables + groups + notes > 0) {
    return true;
  }
  const [enums, { schemas }] = await Promise.all([session.namedEnums(), session.schemas()]);
  return enums.length + schemas.length > 0;
}

export type EditorImportSource = ImportSource & {
  /** Whether the diagram has no object, once the edits on their way are made (MC-08.5). */
  isDiagramEmpty: () => Promise<boolean>;
};

export function createEditorImportSource({
  session,
  layout,
  index,
  viewport,
  startSession,
}: EditorImportOptions): EditorImportSource {
  const wholePatches = new Map<string, WholePatch>();

  async function parsePatch(patchText: string): Promise<ImportReading> {
    const { readPatchAsFile, withLeftOutChanges } = await loadPatchAsFile();
    const { dialect } = await session.summary();
    const { operations, bytes } = await readPatchAsFile(patchText, dialect, startSession);
    const reading = await session.parseImport(bytes, "dbtablesketch");
    if (await hasObjects(session)) {
      return withLeftOutChanges(reading, operations);
    }
    wholePatches.set(reading.import_id, { operations, tableTotal: reading.stats.tables });
    // The log is about types converted to the diagram's dialect, which the changes set themselves.
    return { ...reading, warnings: [] };
  }

  async function applyWholePatch(importId: string, { operations, tableTotal }: WholePatch) {
    await session.tableCap?.check(tableTotal);
    await session.applyPatch(editorMessages.importDialog.title, operations, snapStep);
    wholePatches.delete(importId);
    await session.discardImport(importId);
  }

  return {
    isDiagramEmpty: async () => {
      await session.whenEditsSettle();
      return !(await hasObjects(session));
    },
    parse: (bytes, format, dialect) => {
      const patchText = patchTextOf(bytes, format);
      return patchText === null
        ? session.parseImport(bytes, format, dialect)
        : parsePatch(patchText);
    },
    discard: (importId) => {
      wholePatches.delete(importId);
      return session.discardImport(importId);
    },
    apply: async (importId, onConflict) => {
      const isCanvasEmpty = index.bounds() === null;
      const wholePatch = wholePatches.get(importId);
      // Somebody else may have added the first object since the changes were read.
      if (wholePatch === undefined || (await hasObjects(session))) {
        wholePatches.delete(importId);
        await session.applyImport(importId, onConflict, layout.gridStep);
      } else {
        await applyWholePatch(importId, wholePatch);
      }
      // The first objects of an empty diagram are shown whole (CV-06.2); any other import leaves
      // the view where it is.
      if (isCanvasEmpty) {
        viewport.fitTo(index.bounds());
      }
    },
  };
}
