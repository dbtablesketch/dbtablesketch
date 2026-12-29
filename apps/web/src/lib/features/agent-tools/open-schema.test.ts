// What `open_schema` answers an agent (MC-08.5), whatever opens the schema.
import { expect, test } from "vitest";

import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";

import { openSchemaTool, type OpenedSchema } from "./open-schema.ts";

const { signal } = new AbortController();
const input = { ddl: "CREATE TABLE a (id int);" };

function readingWith(log: Partial<Pick<ImportReading, "warnings" | "skipped">>): ImportReading {
  return {
    import_id: "import-1",
    format: "sql",
    dialect: "mysql",
    stats: { tables: 1, columns: 1, relationships: 0, indexes: 0, groups: 0, notes: 0 },
    warnings: [],
    skipped: [],
    conflicts: [],
    conflicting_groups: [],
    conflicting_enums: [],
    ...log,
  };
}

const answerFor = (opened: OpenedSchema) =>
  openSchemaTool(() => Promise.resolve(opened)).run(input, signal);

test("MC-08.5 a new diagram's answer has the number of tables and that nothing is saved", async () => {
  const answer = await answerFor({
    isNewDiagram: true,
    tableCount: 1,
    dialect: "postgresql",
    reading: null,
  });
  expect(answer).toContain("new PostgreSQL diagram with 1 table.");
  expect(answer).toContain("Nothing is saved yet");
  expect(answer).not.toContain("Not kept");
});

test("MC-08.5 what was not kept is told in line order", async () => {
  const answer = await answerFor({
    isNewDiagram: false,
    tableCount: 2,
    dialect: "mysql",
    reading: readingWith({
      warnings: [{ line: 7, message: "The type is not known" }],
      skipped: [{ line: 3, statement: "CREATE VIEW names" }],
    }),
  });
  expect(answer.split("\n").slice(1)).toEqual([
    "Not kept as written (2):",
    "- Line 3: skipped CREATE VIEW names",
    "- Line 7: The type is not known",
  ]);
});

test("MC-08.5 a long log names the first 20 and how many more there are", async () => {
  const warnings = Array.from({ length: 23 }, (_, index) => ({
    line: index + 1,
    message: `Warning ${index + 1}`,
  }));
  const answer = await answerFor({
    isNewDiagram: true,
    tableCount: 1,
    dialect: "mysql",
    reading: readingWith({ warnings }),
  });
  expect(answer).toContain("Not kept as written (23):");
  expect(answer).toContain("- Line 20: Warning 20\n- and 3 more");
  expect(answer).not.toContain("Warning 21");
});

test("MC-08.5 a second schema is refused while one is being opened, and taken after it", async () => {
  const opened: OpenedSchema = {
    isNewDiagram: true,
    tableCount: 1,
    dialect: "mysql",
    reading: null,
  };
  const opening = Promise.withResolvers<OpenedSchema>();
  const tool = openSchemaTool(() => opening.promise);
  const first = tool.run(input, signal);
  await expect(tool.run(input, signal)).rejects.toMatchObject({ code: "busy" });
  opening.resolve(opened);
  await first;
  await expect(tool.run(input, signal)).resolves.toContain("1 table");
});

test("MC-08.5 a long warning is cut", async () => {
  const answer = await answerFor({
    isNewDiagram: true,
    tableCount: 1,
    dialect: "mysql",
    reading: readingWith({ warnings: [{ line: 1, message: "x".repeat(5000) }] }),
  });
  expect(answer.split("\n").at(-1)).toBe(`- Line 1: ${"x".repeat(197)}...`);
});
