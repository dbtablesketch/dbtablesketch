// Where a place in a text is once the text was changed, and where it was before (RT-02.4). The changes
// are those of a batch: in the order of the text, each placed in the text before all of them. As
// CodeMirror's `mapPos`, without the length of the text, which nobody here knows.
import type { TextChange } from "@dbtablesketch/core-protocol";

/** A part of a text and the length of what is there after the change. */
type ReplacedPart = { from: number; to: number; newLength: number };

/** Where a place goes that text is put in at: -1 stays in front of the text, 1 goes behind it. */
export type PlaceSide = -1 | 1;

function movedOver(position: number, parts: readonly ReplacedPart[], side: PlaceSide): number {
  let shift = 0;
  for (const { from, to, newLength } of parts) {
    if (position < from) {
      break;
    }
    const isInFrontOfInserted = position === to && from === to && side < 0;
    if (position < to || isInFrontOfInserted) {
      const start = from + shift;
      return position === from || side < 0 ? start : start + newLength;
    }
    shift += newLength - (to - from);
  }
  return position + shift;
}

/** The place in the text after the changes. */
export function placeAfter(
  position: number,
  changes: readonly TextChange[],
  side: PlaceSide,
): number {
  const parts = changes.map(({ from, to, insert }) => ({ from, to, newLength: insert.length }));
  return movedOver(position, parts, side);
}

/** The place in the text before the changes; one in new text is where that was put in. */
export function placeBefore(position: number, changes: readonly TextChange[]): number {
  let shift = 0;
  const parts = changes.map(({ from, to, insert }) => {
    const part = { from: from + shift, to: from + shift + insert.length, newLength: to - from };
    shift += insert.length - (to - from);
    return part;
  });
  return movedOver(position, parts, -1);
}
