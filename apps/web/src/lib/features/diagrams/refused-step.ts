// Why an undo or a redo changed nothing, or not everything, in words (RT-05.2 to RT-05.5). The core
// answers with codes and ids only, so the person's name comes from whoever knows who is here.
import type { NotRestoredRelationship } from "@dbtablesketch/core-protocol";

import { CoreRequestError } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";

type KnownNames = {
  /** The name of a person who edits the diagram too; null when nobody knows it. */
  nameOfUser?: (userId: string) => string | null;
  /** The version tagged before the restore or the proposal that stays (RT-07.6, PR-04.4). */
  versionBefore?: string;
};

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The notice of a step that somebody else's change keeps in place; null for any other error. */
export function describeRefusedStep(
  kind: "undo" | "redo",
  error: unknown,
  { nameOfUser, versionBefore }: KnownNames = {},
): string | null {
  if (!(error instanceof CoreRequestError) || error.code !== "conflict") {
    return null;
  }
  const { user_id: userId, kind: objectKind, whole } = error.details;
  const texts = messages.undoFeedback;
  const knownName = typeof userId === "string" ? nameOfUser?.(userId) : null;
  const person = knownName || texts.someone;
  const withVersion = (refusal: string): string =>
    versionBefore ? `${refusal} ${texts.versionBefore(versionBefore)}` : refusal;
  if (whole === "diagram") {
    return withVersion(texts.restoreStays(kind, person));
  }
  // Before the added object: deleting one table of an import does not undo the import.
  if (whole === "step") {
    return withVersion(texts.wholeStepStays(kind, person));
  }
  if (typeof objectKind === "string") {
    return texts.addedObjectStays(knownName || capitalized(texts.someone), objectKind);
  }
  return texts.nothingLeft(kind, person);
}

/** Which relationships an undo or a redo left away (RT-05.4); undefined when all came back. */
export function describeNotRestored(
  relationships: readonly NotRestoredRelationship[],
): string | undefined {
  if (relationships.length === 0) {
    return undefined;
  }
  const names = relationships.flatMap(({ name }) => (name ? [name] : []));
  return messages.undoFeedback.relationshipsStayAway(relationships.length, names);
}
