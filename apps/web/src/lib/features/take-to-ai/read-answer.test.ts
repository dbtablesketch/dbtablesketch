// What is found in a chat's answer (AI-10.4, AI-10.5), with the golden and the faulty answers of
// packages/core-protocol/fixtures/answers/. That the editor applies them is in
// tests/e2e/take-to-ai-answer.spec.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Operation } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { readAnswer } from "./read-answer.ts";

type AnswerFixture = { file: string; patches?: number; problem?: string };

const fixturesFolder = join(
  import.meta.dirname,
  "../../../../../../packages/core-protocol/fixtures/answers",
);
const readFixture = (file: string) => readFileSync(join(fixturesFolder, file), "utf8");
const fixtures = JSON.parse(readFixture("answers.json")) as AnswerFixture[];

const rename = (id: string): Operation => ({ op: "table.update", id, set: { name: `${id}_2` } });
const patchOf = (...operations: Operation[]) => JSON.stringify({ version: 1, ops: operations });
const block = (inside: string, language = "json") => `\`\`\`${language}\n${inside}\n\`\`\``;
const changes = (...operations: Operation[]) => ({ kind: "changes", operations });
const refusal = (text: string) => {
  const answer = readAnswer(text);
  return answer.kind === "refused" ? answer.reason : answer;
};

describe("the changes in an answer", () => {
  test("AI-10.4 every golden answer gives the operations of its blocks, in their order", () => {
    const golden = fixtures.filter(({ problem }) => problem === undefined);
    expect(golden.length).toBeGreaterThan(0);
    for (const { file, patches } of golden) {
      const text = readFixture(file);
      const blocks = [...text.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map(
        ([, inside = ""]) => (JSON.parse(inside) as { ops: Operation[] }).ops,
      );
      expect(blocks, file).toHaveLength(patches ?? 0);
      expect(readAnswer(text), file).toEqual(changes(...blocks.flat()));
      expect(readAnswer(text.replaceAll("\n", "\r\n")), file).toEqual(changes(...blocks.flat()));
    }
  });

  test("AI-10.4 blocks that hold no changes are passed over", () => {
    const text = [
      "Run this first:",
      block("SELECT count(*) FROM users;", "sql"),
      "This is what a row looks like:",
      block('{ "id": 1, "name": "Ada" }'),
      block(patchOf(rename("users"))),
      block("CREATE TABLE users_2 (id int);", "sql"),
      `${block(patchOf(rename("orders")), "")}\nThat is all.`,
    ].join("\n\n");
    expect(readAnswer(text)).toEqual(changes(rename("users"), rename("orders")));
  });

  test("AI-10.4 the kind of fence and its indent do not matter", () => {
    const patch = patchOf(rename("users"));
    for (const text of [
      `~~~json\n${patch}\n~~~`,
      `\`\`\`\`\n${patch}\n\`\`\`\``,
      `1. Rename it:\n\n   \`\`\`json\n   ${patch}\n   \`\`\`\n`,
      `\`\`\`not a block\`\`\` in a line\n${block(patch)}`,
      // A cut answer, whose changes are whole.
      `\`\`\`json\n${patch}`,
    ]) {
      expect(readAnswer(text), text).toEqual(changes(rename("users")));
    }
  });

  test("AI-10.4 changes that were copied without their fences are found too", () => {
    const pretty = JSON.stringify({ version: 1, ops: [rename("a}{"), rename("b")] }, null, 2);
    expect(readAnswer(pretty)).toEqual(changes(rename("a}{"), rename("b")));
    expect(
      readAnswer(`I rename both.\n\njson\n${pretty}\n\nThen {this}:\n${patchOf(rename("c"))}`),
    ).toEqual(changes(rename("a}{"), rename("b"), rename("c")));
  });
});

describe("an answer without changes that can be read", () => {
  test("AI-10.5 words alone are nothing, and a diagram file is no change", () => {
    for (const text of [
      readFixture("faulty/no-patch.md"),
      "",
      block("SELECT 1;", "sql"),
      block('{"format":"dbtablesketch","ops":[]}'),
      "Each table { has } a key.",
    ]) {
      expect(readAnswer(text), text).toEqual({ kind: "nothing" });
    }
  });

  test("AI-10.5 SQL and DBML come with their text, for Import", () => {
    expect(readAnswer(readFixture("faulty/sql.md"))).toEqual({
      kind: "schema",
      language: "sql",
      text: "CREATE TABLE wishlists (\n  id INTEGER PRIMARY KEY,\n  name VARCHAR(120) NOT NULL\n);\n",
    });
    expect(readAnswer(readFixture("faulty/dbml.md"))).toEqual({
      kind: "schema",
      language: "dbml",
      text: "Table wishlists {\n  id integer [pk]\n  name varchar(120) [not null]\n}\n",
    });
  });

  test("AI-10.5 every statement of the schema comes along, and what is no schema does not", () => {
    const type = "CREATE TYPE size AS ENUM ('s', 'm');";
    const table = "CREATE TABLE shirts (size size);";
    const index = "CREATE INDEX shirts_size ON shirts (size);";
    const answer = readAnswer(
      [type, table, "SELECT * FROM shirts;", index].map((part) => block(part, "sql")).join("\n"),
    );
    expect(answer).toEqual({
      kind: "schema",
      language: "sql",
      text: `${type}\n\n${table}\n\n${index}\n`,
    });
    // Without code blocks the words before it are left out.
    expect(readAnswer(`Here you are.\n${type}\n${table}`)).toEqual({
      kind: "schema",
      language: "sql",
      text: `${type}\n${table}`,
    });
  });

  test("AI-10.5 broken JSON says in which line of the answer", () => {
    expect(refusal(readFixture("faulty/broken-json.md"))).toBe(
      "The changes in this answer are not valid JSON: see line 6.",
    );
    const cut = `Here:\n${block(patchOf(rename("a")))}\n\n\`\`\`json\n{"version":1,"ops":[\n  {"op":`;
    expect(refusal(cut)).toBe("The changes in this answer are not valid JSON: see line 8.");
  });

  test("AI-10.5 another version is refused, also in a later block", () => {
    const words = "These changes were written for another version of the app.";
    expect(refusal(readFixture("faulty/later-version.md"))).toBe(words);
    expect(refusal(`${block(patchOf(rename("a")))}\n${block('{"version":2,"ops":[]}')}`)).toBe(
      words,
    );
  });

  test("AI-10.5 a change is named by its place among all of the answer's", () => {
    const text = `${block(patchOf(rename("a"), rename("b")))}\n${block('{"ops":[{"id":"c"}]}')}`;
    expect(refusal(text)).toBe('Change 3 could not be made: it has no name in "op"');
  });

  test("AI-10.5 nested 100,000 levels deep it is refused, closed or not", () => {
    const levels = 100_000;
    for (const end of ["", `${"]".repeat(levels)}]}`]) {
      expect(refusal(block(`{"ops":[${"[".repeat(levels)}${end}`))).toBe(
        "The changes are nested too deep.",
      );
    }
  });

  test("AI-10.5 above 10 MB it is refused, counted in bytes", () => {
    const limit = 10 * 1024 * 1024;
    const words = "This answer is over the limit of 10 MB.";
    expect(refusal("a".repeat(limit + 1))).toBe(words);
    expect(refusal("\u00e9".repeat(limit / 2 + 1))).toBe(words);
    expect(readAnswer("a".repeat(limit))).toEqual({ kind: "nothing" });
  });

  test("AI-10.5 the faulty answers that only the core refuses are read as changes", () => {
    const refused = fixtures.filter(({ problem }) => problem === "refused");
    expect(refused.length).toBeGreaterThan(0);
    for (const { file } of refused) {
      expect(readAnswer(readFixture(file)).kind, file).toBe("changes");
    }
  });
});
