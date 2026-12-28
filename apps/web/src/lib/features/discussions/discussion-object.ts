// What a discussion is about, in words (DS-02.3).
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

/** Finds the name of an object of the diagram, null when the diagram has no such object. */
export type FindObjectName = (kind: "table" | "group" | "note", objectId: string) => string | null;

export type DiscussedObject = {
  kind: DiscussionAnchor["kind"];
  name: string;
  /** Whether the canvas can show it. */
  isOnCanvas: boolean;
};

export function discussedObject(
  anchor: DiscussionAnchor,
  findObjectName: FindObjectName,
): DiscussedObject {
  if (anchor.kind === "diagram") {
    return { kind: anchor.kind, name: discussionMessages.wholeDiagram, isOnCanvas: false };
  }
  const name = findObjectName(anchor.kind, anchor.id);
  return {
    kind: anchor.kind,
    name: name ?? discussionMessages.deletedObjects[anchor.kind],
    isOnCanvas: name !== null,
  };
}

/** A note's first line with something in it stands for its name. */
export function noteName(text: string): string {
  const firstLine = text.split("\n").find((line) => line.trim() !== "");
  return firstLine?.trim() ?? discussionMessages.emptyNote;
}
