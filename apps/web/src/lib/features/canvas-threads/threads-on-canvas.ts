// The canvas threads of the summary as their pins need them (DS-13), with what the open diagram says of
// their objects. Pure, no DOM.
import type { FindObject } from "#lib/features/discussions/discussion-object.ts";
import type { DiscussionAnchor, PinnedThread } from "#lib/server-api/discussions-client.ts";

import { placePins, type Box, type CanvasThread, type ShownPin } from "./pin-places.ts";

/**
 * Those that have a spot now. A pin whose object was deleted is at the spot it had then (DS-13.2). One
 * whose object is there and not drawn, as a group without tables, has none, and none has one on an object
 * while the diagram is still loading.
 */
export function threadsOnCanvas(
  pinnedThreads: readonly PinnedThread[],
  findObject: FindObject,
  boxOf: (anchor: DiscussionAnchor) => Box | null,
): CanvasThread[] {
  return pinnedThreads.flatMap((thread): CanvasThread[] => {
    const { id: threadId, anchor, startedBy, answerCount, isUnread } = thread;
    const state = anchor.kind === "diagram" ? "free" : findObject(anchor.kind, anchor.id).state;
    if (state === "unknown" || (state === "there" && boxOf(anchor) === null)) {
      return [];
    }
    const pin = state === "deleted" ? (thread.lastSpot ?? thread.pin) : thread.pin;
    const isResolved = thread.status === "resolved";
    return [{ threadId, anchor, pin, startedBy, answerCount, isUnread, isResolved }];
  });
}

/** The pins of those threads. */
export const pinsOnCanvas = (
  ...[pinnedThreads, findObject, boxOf]: Parameters<typeof threadsOnCanvas>
): ShownPin[] => placePins(threadsOnCanvas(pinnedThreads, findObject, boxOf), boxOf);
