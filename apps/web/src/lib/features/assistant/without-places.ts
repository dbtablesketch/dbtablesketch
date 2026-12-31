// Apart from the review of suggestions, which is loaded later than the chat that needs this.
import type { Operation } from "@dbtablesketch/core-protocol";

/**
 * The operations without the places of what they add. Those were found on the diagram as it was when
 * the answer ended, and something else may be there by now, so each review finds them again (AI-08.1).
 */
export function withoutPlaces(operations: readonly Operation[]): Operation[] {
  const addedIds = new Set(
    operations.flatMap((operation): (string | undefined)[] => {
      switch (operation.op) {
        case "table.add":
          return [operation.table.id];
        case "note.add":
          return [operation.note.id];
        case "table.duplicate":
          return [operation.new_id];
        default:
          return [];
      }
    }),
  );
  return operations.flatMap((operation): Operation[] => {
    if (operation.op !== "layout.move") {
      return [operation];
    }
    const moves = operation.moves.filter(({ id }) => !addedIds.has(id));
    return moves.length === 0 ? [] : [{ ...operation, moves }];
  });
}
