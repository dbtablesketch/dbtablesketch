// The words of the merge dialog (PG-19.3) for the conflicts the core gives: the cases of
// packages/core-protocol/fixtures/merge/, whose answers the Rust tests hold the core to.
import { readdirSync, readFileSync } from "node:fs";

import type { RequestResult } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { describeConflicts } from "./merge-conflict-words.ts";
import type { MergeConflict } from "./merge-view.ts";

const casesFolder = new URL(
  "../../../../../../packages/core-protocol/fixtures/merge/",
  import.meta.url,
);

type Step = ["set" | "add", string, unknown] | ["remove", string];
type MergeCase = { mine: Step[]; other: Step[]; answer?: RequestResult<"merge.review"> };
type JsonContainer = Record<string, unknown> & unknown[];

const readJson = (fileName: string) =>
  JSON.parse(readFileSync(new URL(fileName, casesFolder), "utf8"));

/** The base with a side's steps, as `fixtures/merge/README.md` has them. */
function fileAfter(steps: Step[]): ArrayBuffer {
  const document = readJson("base.dbts.json");
  for (const [action, pointer, value] of steps) {
    const names = pointer.slice(1).split("/");
    const lastName = names.pop()!;
    const container = names.reduce(
      (parent, name) => parent[name as keyof typeof parent] as JsonContainer,
      document as JsonContainer,
    );
    if (action === "set") {
      (container as Record<string, unknown>)[lastName] = value;
    } else if (action === "add") {
      container.splice(Number(lastName), 0, value);
    } else if (Array.isArray(container)) {
      container.splice(Number(lastName), 1);
    } else {
      delete (container as Record<string, unknown>)[lastName];
    }
  }
  return new TextEncoder().encode(JSON.stringify(document)).buffer as ArrayBuffer;
}

async function conflictsOf(caseName: string): Promise<MergeConflict[]> {
  const { mine, other, answer } = readJson(`${caseName}.json`) as MergeCase;
  return describeConflicts(answer!.conflicts, {
    base: fileAfter([]),
    mine: fileAfter(mine),
    other: fileAfter(other),
  });
}

/** `name field: before | mine | other`. */
const linesOf = async (caseName: string) =>
  (await conflictsOf(caseName)).map((conflict) =>
    conflict.type === "field"
      ? `${conflict.objectName} ${conflict.fieldName}: ${conflict.before} | ${conflict.mine} | ${conflict.other}`
      : conflict.type,
  );

describe("describeConflicts", () => {
  test("PG-19.3 a column's values read as they do on the canvas and in compare mode", async () => {
    expect(await linesOf("column-both-sides")).toEqual(
      expect.arrayContaining([
        "users.mail comment: none | To write to | Login",
        "users.mail default: none | 'a@example.com' | NULL",
        "users.mail identity: none | starts at 1, step 1 | starts at 10, step 5",
        "users.mail name: email | mail | address",
        "users.mail type: varchar(255) | text | varchar(320)",
      ]),
    );
  });

  test("PG-19.3 ids are looked up in the document that has them", async () => {
    expect(await linesOf("index-both-sides")).toContain(
      "posts.posts_first columns: id, status descending | id descending | lower(status)",
    );
    const [lineEnd] = await conflictsOf("rule-column-count");
    expect(lineEnd).toMatchObject({
      type: "field",
      kindName: "Relationship",
      objectName: "user_posts",
      fieldName: "references",
      before: "auth.users.id",
      mine: "auth.users.(id, email)",
      other: "auth.users.email",
      goesWith: ["relationship user_posts"],
    });
  });

  test("PG-19.3 the diagram's own fields and settings have the names of their dialogs", async () => {
    expect(await linesOf("diagram-both-sides")).toContain(
      "My blog dialect: PostgreSQL | MySQL | SQLite",
    );
    expect(await linesOf("settings-both-sides")).toEqual([
      "Blog autosave: none | 30 seconds | 60 seconds",
      "Blog default column type: bigint | int | text",
    ]);
  });

  test("PG-19.3 a deleted table names all that was done in it", async () => {
    expect(await conflictsOf("table-deleted")).toEqual([
      {
        type: "delete",
        key: "table t-posts deleted",
        kindName: "Table",
        objectName: "articles",
        deletedBy: "other",
        whatChanged:
          "1 new column, 1 changed column, 1 changed relationship, 1 deleted index in it, and changed its name",
        changedNames: ["status", "tags", expect.any(String), "user_posts"],
        goesWith: [],
      },
    ]);
  });

  test("PG-19.3 what needs a deleted object is named, with what else the choice takes", async () => {
    expect((await conflictsOf("rule-enum-deleted-new-table"))[0]).toMatchObject({
      type: "delete",
      kindName: "Enum",
      objectName: "post_status",
      whatChanged: "1 new table that needs it",
      changedNames: ["drafts"],
      goesWith: ["column status"],
    });
    expect((await conflictsOf("rule-relationship-of-deleted-tables"))[0]).toMatchObject({
      whatChanged: "1 changed relationship in it",
      goesWith: ["table posts"],
    });
  });

  test("PG-19.3 two primary keys are said with what each side did", async () => {
    expect(await conflictsOf("rule-primary-keys")).toEqual([
      {
        type: "rule",
        key: "table t-users multiple_primary_keys",
        kindName: "Table",
        objectName: "users",
        reason: "Both together would give the table two primary keys.",
        mine: "column email: primary key",
        other: "new column code",
      },
    ]);
  });

  test("PG-19.3 sample data is cut around where the sides differ", async () => {
    const [conflict] = await conflictsOf("records-rows");
    expect(conflict).toMatchObject({ type: "field", fieldName: "sample data" });
    expect((conflict as { mine: string }).mine).toMatch(/^2 rows: 1, ada@example\.org/);
    expect((conflict as { other: string }).other).toMatch(/^3 rows: /);
  });

  test("PG-19.3 no conflict of any case has an empty name, a missing value or an id in it", async () => {
    const caseNames = readdirSync(casesFolder)
      .filter((fileName) => fileName.endsWith(".json") && fileName !== "base.dbts.json")
      .map((fileName) => fileName.slice(0, -".json".length))
      .filter((caseName) => (readJson(`${caseName}.json`) as MergeCase).answer);
    expect(caseNames.length).toBeGreaterThan(30);
    for (const caseName of caseNames) {
      for (const { key, ...shown } of await conflictsOf(caseName)) {
        for (const text of Object.values(shown).flat()) {
          expect(text, `${caseName}, ${key}`).not.toMatch(
            /^$|undefined|\[object|\b[a-z]{1,2}-[a-z]+(-[a-z]+)*\b(?= |$)/,
          );
        }
      }
    }
  });
});
