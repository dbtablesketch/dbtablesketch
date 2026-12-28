// Where an object that somebody else has selected is drawn, in diagram units. Each canvas says it
// from what it draws.
import type { OtherSelection } from "./present-people-list.ts";

type Box = { x: number; y: number; width: number; height: number };

export type SelectedPlace =
  /** A table, a group or a note. */
  | ({ kind: "box" } & Box)
  /** A column's row. */
  | ({ kind: "row" } & Box)
  /** A relationship: the path of its line, and the middle of it. */
  | { kind: "line"; path: string; middle: { x: number; y: number } };

export type PlacedSelection = OtherSelection & { place: SelectedPlace };

/** The selections with their places; an object that is not drawn is left out. */
export function placeSelections(
  selections: readonly OtherSelection[],
  placeOf: (objectId: string) => SelectedPlace | null,
): PlacedSelection[] {
  return selections.flatMap((selection) => {
    const place = placeOf(selection.objectId);
    return place === null ? [] : [{ ...selection, place }];
  });
}
