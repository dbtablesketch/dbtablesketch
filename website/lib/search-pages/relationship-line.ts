// The line of a relationship on an example's board: from the foreign key's row to the row it points
// to, between the two tables, or around the side of two that stand one above the other.
import { crowsFootPath, oneMarkPath, rowMiddle } from "../../components/landing/relationship-marks";
import type { TableColor } from "../../components/landing/table-tint";
import type { ExampleRelationship, ExampleTable } from "./search-pages";

/** The size every example is laid out on; the page scales it to the screen. */
export const exampleBoard = { width: 520, height: 380 };

const cornerRadius = 12;
/** How far beside two tables a line turns when it goes around them. */
const turnDistance = 18;

export type RelationshipLine = {
  /** The line with a crow's foot at the foreign key and a bar at the key it points to. */
  path: string;
  /** The color of the table it points to, as in the app. */
  color: TableColor;
};

type Side = "left" | "right";

/** The table and the row that `orders.customer_id` or `sales.orders.customer_id` names. */
function rowOf(reference: string, tables: readonly ExampleTable[]) {
  const columnStart = reference.lastIndexOf(".");
  const tableName = reference.slice(0, columnStart);
  const columnName = reference.slice(columnStart + 1);
  const table = tables.find((candidate) => candidate.name === tableName);
  const rowIndex = table?.columns.findIndex((column) => column.name === columnName) ?? -1;
  if (table === undefined || rowIndex < 0) {
    throw new Error(`The example has no column ${reference}.`);
  }
  return { table, y: rowMiddle(table.top, rowIndex) };
}

const edgeOf = (table: ExampleTable, side: Side) =>
  side === "left" ? table.left : table.left + table.width;

/** From one point to the other with one vertical part at `turnX`, its corners rounded. */
function turningPath(startX: number, startY: number, endX: number, endY: number, turnX: number) {
  if (startY === endY) {
    return `M${startX} ${startY} H${endX}`;
  }
  const radius = Math.min(cornerRadius, Math.abs(endY - startY) / 2);
  const down = Math.sign(endY - startY);
  const beforeTurn = turnX + Math.sign(startX - turnX) * radius;
  const afterTurn = turnX + Math.sign(endX - turnX) * radius;
  return [
    `M${startX} ${startY} H${beforeTurn}`,
    `Q${turnX} ${startY} ${turnX} ${startY + down * radius}`,
    `V${endY - down * radius}`,
    `Q${turnX} ${endY} ${afterTurn} ${endY} H${endX}`,
  ].join(" ");
}

export function relationshipLine(
  { from, to }: ExampleRelationship,
  tables: readonly ExampleTable[],
): RelationshipLine {
  const start = rowOf(from, tables);
  const end = rowOf(to, tables);
  const isLeftOf = (first: ExampleTable, second: ExampleTable) =>
    first.left + first.width < second.left;
  // Tables one above the other are joined around their right side.
  const startSide: Side = isLeftOf(end.table, start.table) ? "left" : "right";
  const endSide: Side = isLeftOf(start.table, end.table) ? "left" : "right";
  const startX = edgeOf(start.table, startSide);
  const endX = edgeOf(end.table, endSide);
  const turnX = startSide === endSide ? Math.max(startX, endX) + turnDistance : (startX + endX) / 2;
  const markX = endX + (endSide === "right" ? 8 : -8);
  return {
    path: [
      turningPath(startX, start.y, endX, end.y, turnX),
      crowsFootPath(startX, start.y, startSide),
      oneMarkPath(markX, end.y),
    ].join(" "),
    color: end.table.color,
  };
}
