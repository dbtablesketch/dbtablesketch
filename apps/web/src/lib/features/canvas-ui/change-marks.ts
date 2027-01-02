// How compare mode marks what differs (VH-05.2): added, changed or removed, per drawn object.
// The canvas asks for an object's mark and puts it on the element as `data-change`; the look is in
// `change-marks.css`, which only compare mode loads. A sign goes with each color.
export type ChangeMark = "added" | "changed" | "removed";

/** The kinds the canvas draws a mark on. */
export type MarkedKind = "table" | "column" | "relationship" | "group" | "note";

/** The marks of each kind by the id an object is drawn with; what is not in them is the same. */
export type ChangeMarks = Readonly<Record<MarkedKind, ReadonlyMap<string, ChangeMark>>>;

const markedKinds = ["table", "column", "relationship", "group", "note"] as const;

/** Whether the same objects have the same marks. */
export function areSameMarks(first: ChangeMarks, second: ChangeMarks): boolean {
  return markedKinds.every(
    (kind) =>
      first[kind].size === second[kind].size &&
      [...first[kind]].every(([id, mark]) => second[kind].get(id) === mark),
  );
}

/** `change-marks.css` writes the same signs. */
export const changeSigns: Record<ChangeMark, string> = {
  added: "+",
  changed: "~",
  removed: "\u2212",
};

/** The theme token of a mark, a CSS color. */
export function changeColor(mark: ChangeMark): string {
  return `var(--change-${mark})`;
}
