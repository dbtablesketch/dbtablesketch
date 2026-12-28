// What is told of the person's selection (RT-02.3).
import type { Id } from "@dbtablesketch/core-protocol";

import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

/**
 * The most bytes the ids of one message have. The server closes a connection that sends more than
 * 16 KiB, and the rest of the message needs less than 1 KiB.
 */
export const mostSelectionBytes = 15_000;
/** The most ids the server takes. */
export const mostSelectedIds = 1_000;

/**
 * The ids of what is selected. A column goes along with its table, so whoever does not see the column
 * outlines the table. Of a selection too large for one message the first ids are told.
 */
export function selectionToSend(
  selection: Pick<SelectionState, "selectedIds" | "selectedColumnId" | "selectedRelationshipId">,
): Id[] {
  const { selectedColumnId, selectedRelationshipId, selectedIds } = selection;
  const textEncoder = new TextEncoder();
  const ids: Id[] = [];
  let byteCount = 0;
  for (const id of [selectedColumnId, selectedRelationshipId, ...selectedIds]) {
    if (id === null) {
      continue;
    }
    byteCount += textEncoder.encode(JSON.stringify(id)).length + 1;
    if (byteCount > mostSelectionBytes || ids.length === mostSelectedIds) {
      break;
    }
    ids.push(id);
  }
  return ids;
}
