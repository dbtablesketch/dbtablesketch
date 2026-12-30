// The Works with section's example against the app's own core (WS-02.3): when the app writes a
// type or its SQL differently, this fails until scripts/write-dialect-examples.ts runs again.
import { expect, test } from "bun:test";

import { buildDialectExamples } from "../../scripts/write-dialect-examples";
import { dialectExamples } from "./dialect-examples";
import { supportedDatabases } from "./product-facts";

test("WS-02.3 the example of each database is what the app converts and exports today", async () => {
  expect([...dialectExamples]).toEqual(await buildDialectExamples());
});

test("WS-02.3 every database has an example of the same columns, each with SQL of its own", () => {
  expect(dialectExamples.map((example) => example.id)).toEqual(
    supportedDatabases.map((database) => database.id),
  );
  const columnNames = dialectExamples[0]!.columns.map((column) => column.name);
  for (const example of dialectExamples) {
    expect(example.columns.map((column) => column.name)).toEqual(columnNames);
    expect(example.sql).toStartWith("CREATE ");
    expect(example.sql).toEndWith(");");
  }
  expect(new Set(dialectExamples.map((example) => example.sql)).size).toBe(dialectExamples.length);
});
