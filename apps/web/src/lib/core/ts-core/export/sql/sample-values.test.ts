// DR-08.7: sample values in the words of another database. The Rust core has the same cases
// (crates/dbtablesketch-core/src/export/sql/sample_values.rs).
import { expect, test } from "vitest";

import { arrayAsJson, bytesDigits, timeWithWholeOffset } from "./sample-values";

test.each<[string, string]>([
  ["{}", "[]"],
  ["{open}", '["open"]'],
  [`{new,"it's, \\"late\\""}`, `["new", "it's, \\"late\\""]`],
  ["{1,-2.50,NULL}", "[1, -2.50, null]"],
  ["{{1,2},{3,4}}", "[[1, 2], [3, 4]]"],
  ["{007}", '["007"]'],
  ["{1,", "{1,"],
  ['["a"]', '["a"]'],
  ["plain", "plain"],
])("DR-08.7 the array %s is %s in JSON", (text, json) => {
  expect(arrayAsJson(text)).toBe(json);
});

test.each<[string, boolean, string | null]>([
  ["\\x00ff", false, "00ff"],
  ["\\x", false, ""],
  ["\\x0", false, null],
  ["00ff", false, null],
  ["0x00FF", true, "00FF"],
  ["x'00ff'", true, "00ff"],
  ["X''", true, ""],
  ["hex('a')", true, null],
])("DR-08.7 the bytes of %s", (value, isExpression, digits) => {
  expect(bytesDigits(value, isExpression)).toBe(digits);
});

test.each<[string, string]>([
  ["2026-02-03 10:15:00+00", "2026-02-03 10:15:00 +00:00"],
  ["2026-02-03 10:15:00.25+05:30", "2026-02-03 10:15:00.25 +05:30"],
  ["2026-02-03 10:15:00 -0330", "2026-02-03 10:15:00 -03:30"],
  ["2026-02-03 10:15:00", "2026-02-03 10:15:00"],
  ["2026-02-03", "2026-02-03"],
])("DR-08.7 SQL Server reads %s as %s", (text, written) => {
  expect(timeWithWholeOffset(text)).toBe(written);
});
