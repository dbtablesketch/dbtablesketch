import type { Index, Table } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { indexPartsWithColumns, indexPartTexts } from "./index-section.ts";

const table = {
  id: "customers",
  name: "customers",
  columns: [
    { id: "email", name: "email" },
    { id: "country", name: "country" },
    { id: "created_at", name: "created_at" },
  ],
} as Table;

function indexOf(parts: Index["parts"]): Index {
  return { id: "index", name: null, kind: "index", method: null, parts, comment: "" };
}

describe("indexPartTexts", () => {
  test("an expression is said with its text, between the columns", () => {
    const index = indexOf([
      { column_id: "country", order: "asc" },
      { expression: "lower(email)", order: "asc" },
    ]);
    expect(indexPartTexts(table, index)).toEqual(["country", "lower(email)"]);
  });
});

describe("indexPartsWithColumns", () => {
  const index = indexOf([
    { column_id: "country", order: "desc", length: 8 },
    { expression: "lower(email)", order: "desc" },
    { column_id: "email", order: "asc" },
  ]);

  test("a picked column comes last, and what was there stays as it is", () => {
    expect(indexPartsWithColumns(index, ["country", "email", "created_at"])).toEqual([
      ...index.parts,
      { column_id: "created_at", order: "asc" },
    ]);
  });

  test("a column that is not picked goes, and the expression stays", () => {
    expect(indexPartsWithColumns(index, ["country"])).toEqual(index.parts.slice(0, 2));
    expect(indexPartsWithColumns(index, [])).toEqual([index.parts[1]]);
  });
});
