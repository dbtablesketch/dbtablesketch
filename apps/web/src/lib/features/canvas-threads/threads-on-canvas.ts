// The canvas threads of the summary as their pins need them (DS-13), with what the open diagram says of
// their objects. Pure, no DOM.
import type { FindObject } from "#lib/features/discussions/discussion-object.ts";
import type { DiscussionAnchor, PinnedThread } from "#lib/server-api/discussions-client.ts";

import { placePins, type Box, type CanvasThread, type Place, type ShownPin } from "./pin-places.ts";
import type { SeenSpots } from "./seen-spots.ts";

/**
 * Those that have a spot now. A pin whose object was deleted stays where it was seen last, or where the
 * server says that it was (DS-13.2); before one of them is known it is not shown. So it is while the
 * diagram is loaded again. One whose object is there and not drawn, as a group without tables, has none.
 */
export function threadsOnCanvas(
  pinnedThreads: readonly PinnedThread[],
  findObject: FindObject,
  boxOf: (anchor: DiscussionAnchor) => Box | null,
  seenSpots: Pick<SeenSpots, "spotOf">,
): CanvasThread[] {
  function pinOf(thread: PinnedThread): Place | null {
    const { anchor, pin, lastSpot } = thread;
    if (anchor.kind === "diagram") {
      return pin;
    }
    switch (findObject(anchor.kind, anchor.id).state) {
      case "there":
        return boxOf(anchor) === null ? null : pin;
      case "deleted":
        return seenSpots.spotOf(thread) ?? lastSpot;
      case "unknown":
        return seenSpots.spotOf(thread);
    }
  }
  return pinnedThreads.flatMap((thread): CanvasThread[] => {
    const pin = pinOf(thread);
    if (pin === null) {
      return [];
    }
    const { id: threadId, anchor, startedBy, answerCount, isUnread } = thread;
    const isResolved = thread.status === "resolved";
    return [{ threadId, anchor, pin, startedBy, answerCount, isUnread, isResolved }];
  });
}

/** The pins of those threads. */
export const pinsOnCanvas = (
  ...[pinnedThreads, findObject, boxOf, seenSpots]: Parameters<typeof threadsOnCanvas>
): ShownPin[] => placePins(threadsOnCanvas(pinnedThreads, findObject, boxOf, seenSpots), boxOf);
