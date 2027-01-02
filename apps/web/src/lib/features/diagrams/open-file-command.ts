// Opens a chosen or dropped file in the editor (PG-09.1): checks it, hands it to the editor page
// for its diagram id and goes there. An SQL, DBML or schema.rb file is read into a new diagram first,
// and what the core skipped shows in a toast. A document that was in an image becomes a new diagram
// too (EX-13.4). A file that cannot be opened says why in a toast. A file for a new window goes to a
// new tab instead (PG-09.10). In the playground a file over the table cap opens nothing (PG-02.3).
import { goto } from "$app/navigation";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { DocumentCopy } from "#lib/features/diagram-links/document-copy.ts";
import { loadDocumentCopy } from "#lib/features/diagram-links/load-diagram-links.ts";
import { countAction } from "#lib/features/usage-analytics/count-action.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { TableCap } from "#lib/state/table-cap.ts";
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";
import type { OpenedFile } from "#lib/storage/file-storage.ts";
import { importedFileFormat } from "#lib/storage/imported-files.ts";

import { openFileInNewWindow } from "./file-transfer.ts";
import { checkOpenedFile, type LinkedDiagramFile, type OpenedFileHandOff } from "./opened-files.ts";
import { readImportedFile, type ReadImportedFile } from "./read-imported-file.ts";

/** How many of the core's open warnings the toast lists before "and N more". */
const shownWarningCount = 3;

/** Where a file opens: in this window, or in a new tab (PG-09.10). */
export type OpenFilePlace = "here" | "new_window";

type OpenFileOptions = {
  handOff: OpenedFileHandOff;
  /** Where the file's diagram opens. */
  place: DiagramPlace;
  /** The diagram open in the editor, if any. */
  currentDiagramId?: string;
  /** Opens the file in the current editor when it holds the same diagram. */
  openHere?: (file: OpenedFile) => Promise<void>;
  /** Starts a short-lived core session that reads an imported file into a new diagram. */
  startSession: () => Promise<CoreSession>;
  /** "here" when left out. */
  where?: OpenFilePlace;
  /** Called when the browser did not open the new window. */
  onWindowBlocked?: () => void;
};

export async function openFileInEditor(
  file: OpenedFile | null,
  options: OpenFileOptions,
): Promise<void> {
  if (!file) {
    return;
  }
  const check = await checkOpenedFile(file);
  if (!check.ok) {
    toast.error(messages.fileOpening.couldNotOpen, { description: check.message });
    return;
  }
  if (check.diagramId === null) {
    let read: ReadImportedFile;
    try {
      read = await readImportedFile(file, options.startSession);
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
      return;
    }
    const format = importedFileFormat(file.name);
    if (format !== undefined) {
      countAction?.("diagram imported", format);
    }
    showOpenWarnings(read.file.name.slice(0, -".dbts.json".length), read.warnings);
    await openInEditorPage(read.diagramId, read.file, options);
    return;
  }
  if (file.isTakenOut) {
    await openAsNewDiagram(file.bytes, options);
    return;
  }
  if (options.place.readTableCap !== undefined) {
    try {
      await new TableCap(options.place.readTableCap()).check(check.tableCount);
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
      return;
    }
  }
  if (
    options.where !== "new_window" &&
    check.diagramId === options.currentDiagramId &&
    options.openHere
  ) {
    await options.openHere(file);
    return;
  }
  await openInEditorPage(check.diagramId, file, options);
}

/**
 * Opens a document that was taken out of an image as a new diagram, linked to no file, which only
 * Save stores (EX-13.4). The core reads it first, so one it refuses opens nothing.
 */
async function openAsNewDiagram(document: ArrayBuffer, options: OpenFileOptions): Promise<void> {
  let copy: DocumentCopy;
  try {
    const { copyDocument } = await loadDocumentCopy();
    const session = await options.startSession();
    try {
      copy = await copyDocument(session, document);
    } finally {
      session.close();
    }
  } catch (error) {
    toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    return;
  }
  await openInEditorPage(copy.diagramId, copy.file, options);
}

/** Hands the file to the diagram's editor page, in this window or a new tab. */
async function openInEditorPage(
  diagramId: string,
  file: LinkedDiagramFile,
  options: OpenFileOptions,
): Promise<void> {
  if (options.where === "new_window") {
    if (!openFileInNewWindow(diagramId, file, undefined, options.place)) {
      options.onWindowBlocked?.();
    }
    return;
  }
  options.handOff.put(diagramId, file);
  // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
  await goto(options.place.diagramPath(diagramId));
}

function showOpenWarnings(diagramName: string, warnings: string[]): void {
  if (warnings.length === 0) {
    return;
  }
  const shown = warnings.slice(0, shownWarningCount);
  const hiddenCount = warnings.length - shown.length;
  toast.warning(messages.fileOpening.openedWithWarnings(diagramName, warnings.length), {
    description: [
      ...shown,
      ...(hiddenCount > 0 ? [messages.fileOpening.moreWarnings(hiddenCount)] : []),
    ].join("\n"),
    // One warning per line.
    descriptionClass: "whitespace-pre-line",
  });
}
