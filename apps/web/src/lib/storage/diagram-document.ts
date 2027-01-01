// Small changes the storage makes to a saved document without opening it in the core. Saved
// files keep the stable key order of the file format (06-data-model.md, File format), and
// JSON.parse keeps that order, so writing the parsed document back with 2-space indentation and
// a final newline gives the bytes the file format's writer would give, with every field kept.
import { diagramLockMessages } from "#lib/i18n/diagram-lock-messages.ts";

import { StorageError } from "./storage-adapter.ts";

/**
 * The document with a new top-level `name`, everything else unchanged. Fails with the `locked` problem
 * for a locked one, whose name is a part of what is locked (DM-12.8).
 */
export function renameDiagramDocument(bytes: ArrayBuffer, diagramName: string): ArrayBuffer {
  if (isDocumentLocked(parseDocument(bytes))) {
    throw new StorageError("locked", diagramLockMessages.diagramIsLocked);
  }
  return changeDocumentFields(bytes, { name: diagramName });
}

/** The document under another `id`, everything else unchanged (PG-03.2). */
export function giveDocumentNewId(bytes: ArrayBuffer, diagramId: string): ArrayBuffer {
  return changeDocumentFields(bytes, { id: diagramId });
}

/** The document with another code mode text, everything else unchanged (CM-03.7). */
export function giveDocumentDbmlText(bytes: ArrayBuffer, dbmlText: string): ArrayBuffer {
  return changeDocumentFields(bytes, { dbml_text: dbmlText });
}

/**
 * The document unlocked, for one that becomes a new diagram (DM-12.3), everything else unchanged. One
 * that is not locked comes back as it is.
 */
export function unlockDocument(bytes: ArrayBuffer): ArrayBuffer {
  const document = parseDocument(bytes);
  return isDocumentLocked(document)
    ? changeDocumentFields(bytes, { settings: { ...document.settings, locked: false } })
    : bytes;
}

function isDocumentLocked(
  document: Record<string, unknown>,
): document is { settings: { locked: true } } {
  const { settings } = document;
  return (
    settings !== null &&
    typeof settings === "object" &&
    "locked" in settings &&
    settings.locked === true
  );
}

/** Puts new values in the place of the document's own top-level fields. */
function changeDocumentFields(
  bytes: ArrayBuffer,
  changedFields: Record<string, unknown>,
): ArrayBuffer {
  return documentBytes({ ...parseDocument(bytes), ...changedFields });
}

function parseDocument(bytes: ArrayBuffer): Record<string, unknown> {
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new StorageError("failed", "The saved diagram is not valid JSON.", { cause: error });
  }
  if (document === null || typeof document !== "object" || Array.isArray(document)) {
    throw new StorageError("failed", "The saved diagram is not a diagram document.");
  }
  return document as Record<string, unknown>;
}

/** A parsed document in the file format's own layout: 2-space indentation and a final newline. */
export function documentBytes(document: unknown): ArrayBuffer {
  const text = `${JSON.stringify(document, null, 2)}\n`;
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}
