// Changes pasted or uploaded in the Import dialog (AL-01.4): made on a new, empty diagram in a core
// session of their own, as a link's are (PG-04.3), whose file the import then reads. So they only
// ever add to the open diagram, with new ids, name clashes and one undo step as any import has. The
// import sources load this file on demand (load-diagram-links.ts).
import type { Dialect, Operation } from "@dbtablesketch/core-protocol";

import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { snapStep } from "#lib/state/layout-state.svelte.ts";

import { changesProblem, readLinkChanges } from "./link-changes.ts";

export type PatchFile = {
  operations: Operation[];
  /** The diagram the changes make, as a diagram file. */
  bytes: ArrayBuffer;
};

/** Throws an Error that says what is wrong with the text, or which change could not be made. */
export async function readPatchAsFile(
  text: string,
  dialect: Dialect,
  startSession: () => Promise<CoreSession>,
): Promise<PatchFile> {
  const changes = readLinkChanges(text, diagramLinkMessages.pastedChanges);
  if (!changes.ok) {
    throw new Error(changes.message);
  }
  const { operations } = changes;
  const session = await startSession();
  // The import itself says when a playground diagram may not have so many tables (PG-02.2).
  session.tableCap = null;
  try {
    await session.create(messages.newDiagramDialog.defaultName, dialect);
    await session.applyPatch(diagramLinkMessages.changes.label, operations, snapStep);
    return { operations, bytes: await session.serialize({ markSaved: false }) };
  } catch (error) {
    const problem = changesProblem(error);
    throw problem === null ? error : new Error(problem, { cause: error });
  } finally {
    session.close();
  }
}

const diagramOperations: readonly Operation["op"][] = [
  "diagram.update",
  "settings.update",
  "dialect.change",
];

/** The reading with a line in its log when the changes set what an import leaves as it is. */
export function withLeftOutChanges(
  reading: ImportReading,
  operations: readonly Operation[],
): ImportReading {
  if (!operations.some(({ op }) => diagramOperations.includes(op))) {
    return reading;
  }
  const message = diagramLinkMessages.pastedChanges.diagramLeftAsItIs;
  return { ...reading, warnings: [{ line: null, message }, ...reading.warnings] };
}
