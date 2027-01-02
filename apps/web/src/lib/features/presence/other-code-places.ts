// Where the others' cursors are in the server's text (RT-02.4). Somebody's place is one in the text of
// a revision, which this editor may have left behind or not have yet, so the changes of the last
// batches are kept, and each batch moves every place along.
import type { Id, LiveBatchMessage, TextChange } from "@dbtablesketch/core-protocol";

import { isSame } from "#lib/state/is-same.ts";

import { placeAfter } from "./moved-code-place.ts";
import type { OtherCodeSelection } from "./present-people-list.ts";

/** How many batches somebody may be behind. */
const keptBatchCount = 100;

export type CodeRange = { from: number; to: number };

type KeptBatch = {
  connectionId: Id | null;
  /** Null when the batch does not say how the text followed. */
  changes: readonly TextChange[] | null;
};

export type OtherCodePlace = {
  selection: OtherCodeSelection;
  range: CodeRange;
  /** The revision of the text that `range` is in; null once nobody can tell the place. */
  revision: number | null;
  /** Whether the editor has to show it anew: it does not only move with the text. */
  isNew: boolean;
};

/** A selection of nothing does not open up for text that comes in at it. */
export function rangeAfter(
  { from, to }: CodeRange,
  changes: readonly TextChange[],
  isOwnText: boolean,
): CodeRange {
  // Who typed the text has the cursor behind it.
  const end = placeAfter(to, changes, isOwnText ? 1 : -1);
  return { from: from === to ? end : Math.min(end, placeAfter(from, changes, 1)), to: end };
}

/** How the text followed a batch; null when that is not told, or it is another document's text. */
export function codeChangesOf(message: LiveBatchMessage): readonly TextChange[] | null {
  const isReplaced = message.operations?.some(({ op }) => op === "document.replace") ?? false;
  return isReplaced ? null : message.code_changes;
}

export class OtherCodePlaces {
  readonly #places = new Map<Id, OtherCodePlace>();
  readonly #batches = new Map<number, KeptBatch>();
  /** The revision of the last batch; before one came, 0. */
  #lastRevision = 0;

  /** The places of everybody else, as they were told last. Gives the connections that have none now. */
  take(selections: readonly OtherCodeSelection[]): Id[] {
    const connectionIds = new Set(selections.map(({ connectionId }) => connectionId));
    const goneIds = [...this.#places.keys()].filter((id) => !connectionIds.has(id));
    for (const connectionId of goneIds) {
      this.#places.delete(connectionId);
    }
    for (const selection of selections) {
      const { connectionId, from, to, revision } = selection;
      if (!isSame(this.#places.get(connectionId)?.selection, selection)) {
        this.#places.set(connectionId, { selection, range: { from, to }, revision, isNew: true });
      }
    }
    return goneIds;
  }

  /** The document has this batch now. */
  takeBatch(message: LiveBatchMessage): void {
    const { revision, connection_id: connectionId } = message;
    this.#batches.set(revision, { connectionId, changes: codeChangesOf(message) });
    this.#batches.delete(revision - keptBatchCount);
    this.#lastRevision = revision;
    for (const place of this.#places.values()) {
      this.#bringTo(place, revision);
      if (place.selection.connectionId === connectionId) {
        place.isNew = true;
      }
    }
  }

  /**
   * The places in the text of `revision` that are not shown yet. One in a later text waits until this
   * editor has that.
   */
  newPlacesAt(revision: number): OtherCodePlace[] {
    return [...this.#places.values()].filter((place) => {
      this.#bringTo(place, revision);
      return place.isNew && place.revision === revision;
    });
  }

  /** An editor that shows nothing yet needs all of them. */
  showAllAnew(): void {
    for (const place of this.#places.values()) {
      place.isNew = true;
    }
  }

  #bringTo(place: OtherCodePlace, revision: number): void {
    while (place.revision !== null && place.revision < revision) {
      const batch = this.#batches.get(place.revision + 1);
      if (batch === undefined && this.#lastRevision > 0 && place.revision >= this.#lastRevision) {
        // The core has a batch that is told here next.
        return;
      }
      if (batch === undefined || batch.changes === null) {
        // The editor's marks still move with its text, and the person's next message has a place again.
        place.revision = null;
        return;
      }
      const isOwnText = batch.connectionId === place.selection.connectionId;
      place.range = rangeAfter(place.range, batch.changes, isOwnText);
      place.revision += 1;
    }
  }
}
