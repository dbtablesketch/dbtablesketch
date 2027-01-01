// Where a relationship line meets a table on a drawn diagram, and the marks at its ends. The hero's
// diagram and those of the search pages draw with them.
import { schemaHeaderHeight, schemaRowHeight } from "./schema-table-card";

/** The vertical middle of a column's row on the board. */
export function rowMiddle(tableTop: number, rowIndex: number): number {
  return tableTop + schemaHeaderHeight + rowIndex * schemaRowHeight + schemaRowHeight / 2;
}

/** Crow's foot ("many") where a line enters a table at (x, y) from the given side. */
export function crowsFootPath(x: number, y: number, fromSide: "left" | "right"): string {
  const direction = fromSide === "right" ? 1 : -1;
  const spread = 10 * direction;
  return `M${x + spread} ${y} L${x} ${y - 6} M${x + spread} ${y} L${x} ${y + 6} M${x + spread} ${y} L${x} ${y}`;
}

/** A single bar ("one") across a line at (x, y). */
export function oneMarkPath(x: number, y: number, isVertical = false): string {
  return isVertical ? `M${x - 6} ${y} H${x + 6}` : `M${x} ${y - 6} V${y + 6}`;
}
