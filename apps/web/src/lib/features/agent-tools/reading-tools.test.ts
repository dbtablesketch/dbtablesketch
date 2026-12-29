// What the two reading tools take, ask the core for and answer an agent (MC-08.2, MC-08.8), over a
// stand-in for the core session. The core's texts are in crates/dbtablesketch-core/tests/agent_text.rs.
import { readFileSync } from "node:fs";

import proposalLimits from "@dbtablesketch/core-protocol/proposal-limits.json";
import { expect, test, vi } from "vitest";

import { CoreRequestError } from "#lib/core";

import { getDialectRulesTool } from "./get-dialect-rules.ts";
import { getSchemaTool } from "./get-schema.ts";
import { openSchemaTool } from "./open-schema.ts";
import type { DiagramReader } from "./read-for-agent.ts";
import { suggestChangesTool, type ReviewForAgent } from "./suggest-changes.ts";

/** The longest answer of MC-07.6, `LONGEST_AGENT_TEXT` in the core. */
const longestAnswer = 48_000;

const contractText = readFileSync(
  new URL("../../../../../../packages/core-protocol/schema-patch-contract.json", import.meta.url),
  "utf8",
);

function readerThatAnswers(text = "The answer") {
  const exportFile = vi.fn<DiagramReader["exportFile"]>(() =>
    Promise.resolve({
      filename: "Shop-for-ai.md",
      mime: "text/markdown",
      bytes: new TextEncoder().encode(text).buffer as ArrayBuffer,
    }),
  );
  return { exportFile };
}

const readSchema = (
  reader: DiagramReader,
  input: Record<string, unknown>,
  signal = new AbortController().signal,
) => getSchemaTool(reader).run(input, signal);

const readRules = (reader: DiagramReader, input: Record<string, unknown>) =>
  getDialectRulesTool(reader, () => "mariadb").run(input, new AbortController().signal);

test("MC-08.2 get_schema answers the core's text of the whole diagram with a new mark each time", async () => {
  const reader = readerThatAnswers("# Größe\n");
  expect(await readSchema(reader, {})).toBe("# Größe\n");
  await readSchema(reader, { level: "simple", tables: ["orders"], with_ids: true });
  const [first, second] = reader.exportFile.mock.calls;
  expect(first?.slice(0, 2)).toEqual(["markdown_ai", "all"]);
  expect(first?.[2]).toMatchObject({ level: null, tables: null, with_ids: null });
  expect(second?.[2]).toMatchObject({ level: "simple", tables: ["orders"], with_ids: true });
  const marks = [first, second].map((call) => call?.[2].mark);
  for (const mark of marks) {
    expect(mark).toMatch(/^[0-9a-f]{32}$/);
  }
  expect(marks[0]).not.toBe(marks[1]);
});

test("MC-08.2 get_schema names the field that is wrong and asks the core for nothing", async () => {
  const reader = readerThatAnswers();
  for (const [input, field] of [
    [{ level: "short" }, "level"],
    [{ tables: "orders" }, "tables"],
    [{ tables: [] }, "tables"],
    [{ tables: ["orders", 1] }, "tables"],
    [{ with_ids: "yes" }, "with_ids"],
    [{ table: "orders" }, "table"],
  ] as const) {
    await expect(readSchema(reader, input)).rejects.toMatchObject({
      code: "wrong_input",
      message: expect.stringContaining(`"${field}"`),
    });
  }
  expect(reader.exportFile).not.toHaveBeenCalled();
});

test("MC-08.2 a name the diagram does not have is refused in the core's words", async () => {
  const reason = 'This diagram has no table "nobody".';
  const reader = {
    exportFile: () => Promise.reject(new CoreRequestError("invalid_request", reason, "export")),
  };
  await expect(readSchema(reader, { tables: ["nobody"] })).rejects.toMatchObject({
    code: "wrong_input",
    message: reason,
  });
});

test("MC-08.1 a schema that is read when its diagram is gone is not answered", async () => {
  const closing = new AbortController();
  const reader = readerThatAnswers();
  const answering = readSchema(reader, {}, closing.signal);
  closing.abort();
  await expect(answering).rejects.toMatchObject({ code: "tool_gone" });
});

test("MC-08.2 get_dialect_rules asks for the types of the open diagram's database or another", async () => {
  const reader = readerThatAnswers("The types");
  expect(await readRules(reader, { part: "types" })).toBe("The types");
  await readRules(reader, { part: "types", dialect: "sqlite" });
  expect(reader.exportFile.mock.calls.map(([, , options]) => options)).toEqual([
    { dialect_types: "mariadb" },
    { dialect_types: "sqlite" },
  ]);
});

test("MC-08.2 get_dialect_rules answers the published contract with every limit, and it fits", async () => {
  const answer = await readRules(readerThatAnswers(), { part: "patch" });
  expect(answer.endsWith(`\n\n${contractText}`)).toBe(true);
  const introduction = answer.slice(0, -contractText.length);
  expect(introduction).toContain(`1 to ${proposalLimits.longest_title} characters`);
  expect(introduction).toContain(`at most ${proposalLimits.longest_message}`);
  expect(introduction).toContain("at most 10 MB");
  expect(answer.length).toBeLessThanOrEqual(longestAnswer);
});

test("MC-08.2 another part or database is answered with those there are", async () => {
  const reader = readerThatAnswers();
  for (const input of [{}, { part: "limits" }]) {
    await expect(readRules(reader, input)).rejects.toMatchObject({
      code: "wrong_input",
      message: expect.stringContaining("types, patch"),
    });
  }
  await expect(readRules(reader, { part: "types", dialect: "oracle" })).rejects.toMatchObject({
    code: "wrong_input",
    message: expect.stringContaining("sqlite"),
  });
  await expect(readRules(reader, { part: "types", table: "a" })).rejects.toMatchObject({
    code: "wrong_input",
    message: expect.stringContaining('"table"'),
  });
});

test("MC-08.8 each tool says whether it only reads and whether its answer holds what people typed", () => {
  const reader = readerThatAnswers();
  const tools = [
    getSchemaTool(reader),
    getDialectRulesTool(reader, () => "mysql"),
    openSchemaTool(() => Promise.reject(new Error("not called"))),
    suggestChangesTool({} as ReviewForAgent),
  ];
  expect(
    tools.map(({ name, isReadOnly, answersWhatPeopleTyped }) => [
      name,
      isReadOnly,
      answersWhatPeopleTyped,
    ]),
  ).toEqual([
    ["get_schema", true, true],
    ["get_dialect_rules", true, false],
    ["open_schema", false, false],
    ["suggest_changes", false, true],
  ]);
});
