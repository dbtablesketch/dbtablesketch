// DR-08.7: what only another database reads is found in checks and defaults, and nothing else is. The
// Rust core has the same cases (crates/dbtablesketch-core/src/export/foreign_expressions.rs).
import type { Dialect } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { typeCatalog } from "../type-catalog";
import { everyDialect } from "./every-type-cases";
import { comparedWithNoValue, enumValuesOf, foreignPartOf } from "./foreign-expressions";
import { columnOf, tableOf, typeOf } from "./sqlite-hard-cases";

test.each<[Dialect, string, string | null]>([
  ["mysql", "label ~ '^[a-z]+$'", "~"],
  ["mysql", "flags & ~1 = 0", null],
  ["postgresql", "label ~ '^[a-z]+$'", null],
  ["sqlserver", "'open'::text", "::"],
  ["postgresql", "'open'::text", null],
  ["sqlite", "label ILIKE 'a%'", "ILIKE"],
  ["sqlite", "label GLOB 'a*'", null],
  ["postgresql", "label NOT REGEXP 'a'", "REGEXP"],
  ["mysql", "nextval('numbers')", "nextval()"],
  ["postgresql", "getdate()", "getdate()"],
  ["sqlserver", "getdate()", null],
  ["sqlite", "label <> 'getdate() ~ ::'", null],
  ["mysql", "glob > 0", null],
  ["sqlserver", "my_own(label) > 0", null],
])("DR-08.7 in %s the foreign part of %s is %s", (dialect, expression, foreignPart) => {
  expect(foreignPartOf(dialect, expression)).toBe(foreignPart);
});

test.each(everyDialect)("DR-08.7 no function of the catalog of %s is foreign to it", (dialect) => {
  const foreign = typeCatalog(dialect).functions.filter(
    (name) => foreignPartOf(dialect, `${name}()`) !== null,
  );
  expect(foreign).toEqual([]);
});

test("DR-08.7 a text that is none of an enum's values is found beside its column", () => {
  const table = tableOf("loans", {
    columns: [
      columnOf("loans.status", typeOf("enum", [], ["out", "it's late"])),
      columnOf("loans.note", typeOf("text")),
    ],
  });
  const textIn = (expression: string) =>
    comparedWithNoValue("postgresql", table, expression, (column) => enumValuesOf(column, []))
      ?.text ?? null;
  expect(textIn("status <> ''")).toBe("");
  expect(textIn("'gone' = status")).toBe("gone");
  expect(textIn("status = 'it''s late' OR note = 'gone'")).toBeNull();
});
