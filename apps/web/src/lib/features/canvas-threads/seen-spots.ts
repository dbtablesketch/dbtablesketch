// Where the pins on objects were seen last (DS-13.2). When an object is deleted its pin stays exactly
// there: the server's spot comes with a later answer, and is worked out without what this person chose to
// see of a table. Pure, no DOM.
import type { PinnedThread } from "#lib/server-api/discussions-client.ts";

import type { NewPin, Place } from "./pin-places.ts";

const isSamePlace = (first: NewPin, second: NewPin): boolean =>
  JSON.stringify(first.anchor) === JSON.stringify(second.anchor) &&
  first.pin.x === second.pin.x &&
  first.pin.y === second.pin.y;

export class SeenSpots {
  readonly #spots = new Map<string, NewPin & { spot: Place }>();

  /** While its object is there, or right before it goes. */
  note({ id, anchor, pin }: Pick<PinnedThread, "id" | "anchor" | "pin">, spot: Place): void {
    this.#spots.set(id, { anchor, pin, spot });
  }

  forget(threadId: string): void {
    this.#spots.delete(threadId);
  }

  /** Null when it was not seen, or was moved or connected since. */
  spotOf(thread: Pick<PinnedThread, "id" | "anchor" | "pin">): Place | null {
    const seen = this.#spots.get(thread.id);
    return seen !== undefined && isSamePlace(seen, thread) ? seen.spot : null;
  }
}
