import { describe, expect, test } from "vitest";

import { tableTabStep, type CanvasTableStops } from "./canvas-table-keys.ts";

/** A focus stop as the step reads it: what it holds, and nothing of a page. */
class Stop {
  readonly name: string;
  readonly #parts: Stop[];

  constructor(name: string, parts: Stop[] = []) {
    this.name = name;
    this.#parts = parts;
  }

  contains(other: unknown): boolean {
    return other === this || this.#parts.some((part) => part === other);
  }
}

const tableIcon = new Stop("the table's comment icon");
const columnIcon = new Stop("the column's comment icon");
const users = new Stop("users", [tableIcon, columnIcon]);
const orders = new Stop("orders");
const before = new Stop("a tool before");
const after = new Stop("a tool after");
const tables = [users, orders];

const stops = {
  tableStopOf: (element) => tables.find((table) => table.contains(element)) ?? null,
  tableIdOf: (tableStop) => (tableStop as unknown as Stop).name,
  tabOrder: () => tables.map(({ name }) => name),
} as CanvasTableStops;

const inPage = [before, users, tableIcon, columnIcon, orders, after] as unknown as HTMLElement[];

const stepFrom = (target: Stop, direction: 1 | -1) =>
  tableTabStep(target as unknown as HTMLElement, direction, inPage, stops);

describe("Tab on a table and its comment icons", () => {
  test("TH-04.2 goes through the table's own icons, then to the next table", () => {
    expect(stepFrom(users, 1)).toEqual({ kind: "focus-element", element: tableIcon });
    expect(stepFrom(tableIcon, 1)).toEqual({ kind: "focus-element", element: columnIcon });
    expect(stepFrom(columnIcon, 1)).toEqual({
      kind: "focus-table",
      tableId: "orders",
      direction: 1,
    });
    expect(stepFrom(orders, 1)).toEqual({ kind: "focus-element", element: after });
  });

  test("TH-04.2 Shift+Tab goes back through the icons to their table, and from it to what is before", () => {
    expect(stepFrom(columnIcon, -1)).toEqual({ kind: "focus-element", element: tableIcon });
    expect(stepFrom(tableIcon, -1)).toEqual({ kind: "focus-element", element: users });
    expect(stepFrom(orders, -1)).toEqual({ kind: "focus-table", tableId: "users", direction: -1 });
    expect(stepFrom(users, -1)).toEqual({ kind: "focus-element", element: before });
  });
});
