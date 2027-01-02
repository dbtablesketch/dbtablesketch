// DR-08.7: checks and indexed expressions in the words of another database. The cases are shared
// (packages/core-protocol/fixtures/dialect-conversion/expressions.json), and the Rust core's test
// (dialect_conversion/convert_expression.rs) reads the same file.
import { readFileSync } from "node:fs";

import type { ColumnType, Dialect } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { convertExpression } from "./convert-expression";

type SharedExpression = { from: Dialect; to: Dialect; expression: string; converted: string };

const { table, cases } = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../../packages/core-protocol/fixtures/dialect-conversion/expressions.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as {
  table: { name: string; columns: { name: string; type: ColumnType }[] };
  cases: SharedExpression[];
};

test.each(cases)("DR-08.7 $from to $to: $expression", ({ from, to, expression, converted }) => {
  expect(convertExpression(expression, table, from, to)).toBe(converted);
});
