// What a discussion is about, in words (DS-02.3), and what is said of it once it is deleted (DS-05).
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import type {
  DiscussedObjectId,
  DiscussionAnchor,
  LastAnchorName,
} from "#lib/server-api/discussions-client.ts";

/** An object of a thread as the open diagram has it. */
export type FoundObject =
  | { state: "there"; name: string }
  /** The name and the person are null when they are not known here. */
  | { state: "deleted"; lastName: string | null; deletedBy: string | null }
  /** The diagram is still loading, which says nothing about the object. */
  | { state: "unknown" };

export type FindObject = (kind: DiscussedObjectId["kind"], objectId: string) => FoundObject;

export type DiscussedObject = {
  kind: DiscussionAnchor["kind"];
  name: string;
  /** Whether the canvas can show it, and why it cannot; null for the whole diagram. */
  isOnCanvas: boolean;
  notOnCanvasReason: string | null;
};

export type DescribeObject = (
  anchor: DiscussionAnchor,
  lastAnchorName?: LastAnchorName,
) => DiscussedObject;

/** `lastAnchorName` is what the server says with the thread; what was seen here goes before it. */
export function discussedObject(
  anchor: DiscussionAnchor,
  findObject: FindObject,
  lastAnchorName: LastAnchorName = null,
): DiscussedObject {
  const { kind } = anchor;
  if (kind === "diagram") {
    const name = discussionMessages.wholeDiagram;
    return { kind, name, isOnCanvas: false, notOnCanvasReason: null };
  }
  const { notOnCanvas, objectKinds, deletedObject } = discussionMessages;
  const found = findObject(kind, anchor.id);
  switch (found.state) {
    case "there":
      return { kind, name: found.name, isOnCanvas: true, notOnCanvasReason: null };
    case "deleted":
      return {
        kind,
        name: deletedObject(kind, found.lastName ?? lastAnchorName),
        isOnCanvas: false,
        notOnCanvasReason: notOnCanvas.deleted(kind),
      };
    case "unknown":
      return {
        kind,
        name: objectKinds[kind],
        isOnCanvas: false,
        notOnCanvasReason: notOnCanvas.loading,
      };
  }
}

/** What the field for a first message says once the server did not have its object (DS-05.5). */
export function objectGoneSentence(object: DiscussedObjectId, findObject: FindObject): string {
  const { kind } = object;
  const sentences = discussionMessages.objectGone;
  const found = findObject(kind, object.id);
  if (found.state === "there") {
    return sentences.notSaved(kind, found.name);
  }
  const { lastName, deletedBy } =
    found.state === "deleted" ? found : { lastName: null, deletedBy: null };
  return deletedBy === null
    ? sentences.deleted(kind, lastName)
    : sentences.deletedBy(deletedBy, kind, lastName);
}

/** A note's first line with something in it stands for its name. */
export function noteName(text: string): string {
  const firstLine = text.split("\n").find((line) => line.trim() !== "");
  return firstLine?.trim() ?? discussionMessages.emptyNote;
}
