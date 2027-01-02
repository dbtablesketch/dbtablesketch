// What `open_schema` takes (MC-08.5): one schema and a database, everything else refused by name.
import { expect, test } from "vitest";

import { readSchemaInput } from "./schema-input.ts";

test("MC-08.5 one of ddl, dbml and patch is taken, with a dialect if wanted", () => {
  expect(readSchemaInput({ ddl: "CREATE TABLE a (id int);" })).toEqual({
    kind: "ddl",
    text: "CREATE TABLE a (id int);",
    dialect: null,
  });
  expect(readSchemaInput({ ddl: null, dbml: "Table a {}", dialect: "sqlserver" })).toEqual({
    kind: "dbml",
    text: "Table a {}",
    dialect: "sqlserver",
  });
});

test("MC-08.5 changes are taken as an object and as its JSON", () => {
  const patch = { ops: [{ op: "table.add", table: { id: "a", name: "a" } }] };
  const text = JSON.stringify(patch);
  expect(readSchemaInput({ patch }).text).toBe(text);
  expect(readSchemaInput({ patch: text }).text).toBe(text);
});

test.each([
  ["nothing", {}, "one of ddl, dbml and patch"],
  ["only a dialect", { dialect: "mysql" }, "one of ddl, dbml and patch"],
  ["two schemas", { ddl: "x", patch: { ops: [] } }, "ddl and patch"],
  ["another field", { ddl: "x", sql: "y" }, '"sql"'],
  ["a text that is none", { ddl: 5 }, '"ddl"'],
  ["changes that are none", { patch: 5 }, '"patch"'],
  ["an empty text", { dbml: " \n" }, '"dbml"'],
  ["a database's other name", { ddl: "x", dialect: "pgsql" }, "mysql"],
])("MC-08.5 %s is refused by name", (_, input, named) => {
  expect(() => readSchemaInput(input)).toThrow(
    expect.objectContaining({ code: "wrong_input", message: expect.stringContaining(named) }),
  );
});
