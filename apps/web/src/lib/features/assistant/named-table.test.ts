// Which table a name in an answer stands for (AI-06.6).
import { expect, test } from "vitest";

import { TableNames, type NamedTable } from "./named-table.ts";

const table = (id: string, name: string, schemaName: string | null = null): NamedTable => ({
  id,
  name,
  schema_name: schemaName,
});

test("AI-06.6 a table is found by its name, alone or with its schema", () => {
  const names = new TableNames([table("a", "users"), table("b", "orders", "shop")]);
  expect(names.find("users")).toBe("a");
  expect(names.find("orders")).toBe("b");
  expect(names.find("shop.orders")).toBe("b");
  for (const other of ["Users", "user", "users.id", "public.users", "shop", "", "constructor"]) {
    expect(names.find(other), other).toBeNull();
  }
});

test("AI-06.6 a name that two schemas have is a table only with its schema", () => {
  const names = new TableNames([table("a", "users", "auth"), table("b", "users", "shop")]);
  expect(names.find("users")).toBeNull();
  expect(names.find("auth.users")).toBe("a");
  expect(names.find("shop.users")).toBe("b");
});

test("AI-06.6 the name as the diagram shows it goes first", () => {
  const names = new TableNames([table("a", "users"), table("b", "users", "auth")]);
  expect(names.find("users")).toBe("a");
  expect(names.find("auth.users")).toBe("b");
});

test("AI-06.6 a name that two tables have in the same place is none", () => {
  const names = new TableNames([table("a", "users"), table("b", "users")]);
  expect(names.find("users")).toBeNull();
});

test("AI-06.6 a reason has its tables as pieces, by name or by id", () => {
  const names = new TableNames([
    table("id-1", "orders", "shop"),
    table("id-2", "order items"),
    table("id-3", "order"),
  ]);
  expect(names.piecesOf("Table orders already has a primary key (id)")).toEqual([
    { text: "Table ", tableId: null },
    { text: "orders", tableId: "id-1" },
    { text: " already has a primary key (id)", tableId: null },
  ]);
  expect(names.piecesOf("Column total is not in table id-1")).toEqual([
    { text: "Column total is not in table ", tableId: null },
    { text: "shop.orders", tableId: "id-1" },
  ]);
  expect(names.piecesOf("Table order items is not table order.")).toEqual([
    { text: "Table ", tableId: null },
    { text: "order items", tableId: "id-2" },
    { text: " is not table ", tableId: null },
    { text: "order", tableId: "id-3" },
    { text: ".", tableId: null },
  ]);
});

test("AI-06.6 a reason without a table of the diagram stays one text", () => {
  const names = new TableNames([table("a", "order")]);
  for (const reason of [
    "Table orders has no sample data to change",
    "Column id is not in table order-items",
    "Column id is not in table order.items",
    "Object order does not exist",
    "The table does not have it",
    "Table ",
    "<img src=x onerror=alert(1)>",
  ]) {
    expect(names.piecesOf(reason)).toEqual([{ text: reason, tableId: null }]);
  }
  expect(names.piecesOf("")).toEqual([]);
});
