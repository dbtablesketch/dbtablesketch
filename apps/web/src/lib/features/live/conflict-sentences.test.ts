// What people read when their changes met (RT-01.4 to RT-01.6, RT-05.5): each sentence, with names and
// values and never an id.
import type {
  LiveBatchMessage,
  LiveNotApplied,
  LiveReplacedChange,
} from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { conflictNoticeWords } from "./conflict-notice.ts";
import { conflictsOf } from "./conflict-sentences.ts";
import { batchAt } from "./live-session-steps.ts";
import type { LiveReceived } from "./live-session.svelte.ts";

const email = { kind: "column", name: "email", table: "users" };
const users = { kind: "table", name: "users" };
const named = (name: string, ...params: number[]) => ({ name, params, array_dims: 0 });
const someId = "0193b8a0-0000-7000-8000-0000000000a1";

const typeChange: LiveReplacedChange = {
  user_id: "omar",
  object: email,
  field: "type",
  before: named("text"),
  after: named("varchar", 255),
};

const people = {
  ownUserId: "sara",
  nameOf: (userId: string) => ({ omar: "Omar", silent: "  " })[userId] ?? null,
};

/** Sara's own change took the place of these values. */
function mineReplaced(...replaced: LiveReplacedChange[]) {
  const message = batchAt(6, "mine", { user_id: "sara", user_name: "Sara" });
  return conflictsOf({ message, notApplied: [], isOwn: true, replaced }, people);
}

/** Omar's change took the place of these values of Sara's. */
function omarReplaced(...replaced: Partial<LiveReplacedChange>[]) {
  const message = batchAt(6, "theirs", { user_id: "omar", user_name: "Omar" });
  const ofSara = replaced.map((change) => ({ ...typeChange, user_id: "sara", ...change }));
  return conflictsOf({ message, notApplied: [], isOwn: false, replaced: ofSara }, people);
}

function notApplied(changes: Partial<LiveNotApplied>) {
  const change: LiveNotApplied = {
    batch_id: "mine",
    label: "Column users.email changed",
    code: "conflict",
    message: "It is taken",
    ...changes,
  };
  const message = batchAt(6, "theirs", { user_id: "omar", user_name: "Omar" });
  const received = { message, notApplied: [change], isOwn: false, replaced: [] };
  return conflictsOf(received, people)[0];
}

test("DM-12.6 what a lock refused says who locked the diagram, and never the core's words", () => {
  for (const code of ["locked", "diagram_locked"] as const) {
    const refused = (user_id: string | undefined) =>
      notApplied({ code, message: "This Blog is locked.", details: { user_id } })?.text;
    expect(refused("omar")).toBe(
      '"Column users.email changed" was not applied: Omar locked this diagram.',
    );
    for (const nobodyKnown of [undefined, someId]) {
      expect(refused(nobodyKnown)).toBe(
        '"Column users.email changed" was not applied: This diagram is locked.',
      );
    }
  }
});

const textsOf = (conflicts: { text: string }[]) => conflicts.map(({ text }) => text);

describe("RT-01.4 a field that both set", () => {
  test("whoever's value went reads both values, and so does the other", () => {
    expect(textsOf(omarReplaced({ before: named("varchar", 255), after: named("text") }))).toEqual([
      "Omar set the type of users.email to text at the same moment. Yours was varchar(255).",
    ]);
    expect(textsOf(mineReplaced(typeChange))).toEqual([
      "Omar set the type of users.email to text at the same moment. Yours, varchar(255), took its place.",
    ]);
  });

  test("a deleted account and somebody without a name are told as such", () => {
    const texts = textsOf(
      mineReplaced(
        { ...typeChange, user_id: null },
        { ...typeChange, user_id: "silent" },
        { ...typeChange, user_id: someId },
      ),
    );
    expect(texts).toEqual([
      expect.stringMatching(/^Deleted account set /),
      expect.stringMatching(/^Somebody set /),
    ]);
  });

  test("a value that was the same, and what others lost, give no notice", () => {
    expect(omarReplaced({ before: named("text"), after: named("text") })).toEqual([]);
    expect(omarReplaced({ user_id: "lea" })).toEqual([]);
  });

  test.each<[string, Partial<LiveReplacedChange>, string]>([
    [
      "a name",
      { field: "name", before: "mail", after: "inbox" },
      "Omar set the name of a column of users to inbox at the same moment. Yours was mail.",
    ],
    [
      "a comment",
      { object: users, field: "comment", before: "", after: "All\npeople" },
      'Omar set the comment of users to "All people" at the same moment. Yours was nothing.',
    ],
    [
      "yes and no",
      { field: "nullable", before: true, after: false },
      "Omar set Nullable of users.email to no at the same moment. Yours was yes.",
    ],
    [
      "a default",
      { field: "default", before: { kind: "string", value: "it's" }, after: { kind: "null" } },
      "Omar set the default of users.email to NULL at the same moment. Yours was 'it''s'.",
    ],
    [
      "an enum as the type",
      {
        before: { enum_id: someId, array_dims: 0 },
        after: named("text"),
        names: { [someId]: "status" },
      },
      "Omar set the type of users.email to text at the same moment. Yours was status.",
    ],
    [
      "a group that is gone",
      { object: users, field: "group_id", before: someId, after: null },
      "Omar set the group of users to nothing at the same moment. Yours was a deleted one.",
    ],
    [
      "the database",
      {
        object: { kind: "diagram", name: "Shop" },
        field: "dialect",
        before: "mysql",
        after: "sqlite",
      },
      "Omar set the database of the diagram to SQLite at the same moment. Yours was MySQL.",
    ],
    [
      "a cell",
      { object: users, field: "cell", column: "email", row: 1, before: "a", after: 3 },
      "Omar set the value of email in row 2 of users to 3 at the same moment. Yours was a.",
    ],
    [
      "sample data",
      { object: users, field: "records", before: { rows: [] }, after: null },
      "Omar changed the sample data of users at the same moment, in place of your change.",
    ],
    [
      "a note",
      { object: { kind: "note", name: null }, field: "content", before: "a", after: "b" },
      'Omar set the text of a note to "b" at the same moment. Yours was "a".',
    ],
  ])("%s", (_name, change, sentence) => {
    expect(textsOf(omarReplaced(change))).toEqual([sentence]);
  });
});

describe("RT-01.5 something that was deleted", () => {
  test("a change that is not applied says what was deleted and by whom", () => {
    const details = { id: someId, user_id: "omar" };
    const conflict = notApplied({
      code: "not_found",
      message: `Column ${someId} does not exist`,
      details,
      deleted: users,
      written_text: "contact",
    });
    expect(conflict).toEqual({
      text: '"Column users.email changed" was not applied: Omar deleted the table users.',
      lostText: "contact",
      isLostTextUnsaid: true,
    });
    // The account that deleted it is gone too.
    expect(notApplied({ code: "not_found", deleted: email })?.text).toContain(
      "Deleted account deleted the column users.email.",
    );
  });

  test("changes that a delete took along are one sentence for each of the two", () => {
    const deleted = { deleted: users, after: null };
    const texts = ["First", "Second"];
    const [conflict, ...others] = omarReplaced(
      ...texts.map((before) => ({ ...deleted, field: "comment", before })),
      { ...deleted, field: null, before: null },
    );
    expect(others).toEqual([]);
    expect(conflict).toMatchObject({
      text: "Omar deleted the table users at the same moment, with your change to it.",
      lostText: "First\n\nSecond",
    });
    expect(mineReplaced({ ...typeChange, ...deleted })).toEqual([
      {
        text: "Omar changed the table users at the same moment. You deleted it with that change.",
        lostText: null,
        isLostTextUnsaid: true,
      },
    ]);
  });
});

describe("RT-01.6 a change that breaks a rule beside another", () => {
  test("the person reads the reason and who it was", () => {
    const message = "Table users already has a primary key; a table can have only one";
    expect(notApplied({ message, details: { user_id: "omar" } })?.text).toBe(
      `"Column users.email changed" was not applied: ${message}. Omar changed it at the same moment.`,
    );
  });

  test("no sentence has an id", () => {
    expect(notApplied({ message: `Enum ${someId} is still used` })?.text).toBe(
      '"Column users.email changed" was not applied: It does not fit the diagram any more.',
    );
    expect(notApplied({ code: "not_found", message: `Table ${someId} is gone` })?.text).toBe(
      '"Column users.email changed" was not applied: What it needs is not there any more.',
    );
  });

  test("code that was refused stays, and the notice says so", () => {
    const text = notApplied({ code: "code_conflict", is_code_kept: true })?.text;
    expect(text).toBe("Your code was not applied and stays in the editor: It is taken.");
  });
});

describe("RT-06.4 code that no longer fits", () => {
  const refusedCode = (details: Record<string, unknown>) =>
    notApplied({
      code: "code_conflict",
      is_code_kept: true,
      message: "The code has errors",
      details: { diagnostics: [], ...details },
    })?.text;

  test("says who did what to the object it needs", () => {
    const object = { id: "users", kind: "table", name: "users", change: "deleted" };
    expect(refusedCode({ user_id: "omar", object })).toBe(
      "Your code no longer fits: Omar deleted the table users.",
    );
    expect(refusedCode({ user_id: "omar", object: { ...object, change: "renamed" } })).toBe(
      "Your code no longer fits: Omar renamed the table users.",
    );
    const column = { id: "x", kind: "column", name: "email", table: "users", change: "added" };
    expect(refusedCode({ user_id: "omar", object: column })).toBe(
      "Your code no longer fits: Omar added the column users.email.",
    );
    expect(refusedCode({ object })).toBe(
      "Your code no longer fits: Deleted account deleted the table users.",
    );
  });

  test("says who changed the same place, and nobody when nobody did", () => {
    expect(refusedCode({ user_id: "omar" })).toBe(
      "Your code no longer fits: Omar changed the same code at the same moment.",
    );
    expect(refusedCode({})).toBe(
      "Your code was not applied and stays in the editor: The code has errors.",
    );
  });
});

describe("RT-05.5 a change of the whole diagram", () => {
  test("an undo that is not applied is named as one", () => {
    const text = notApplied({
      turned: "undo",
      label: "Import",
      details: { user_id: "omar" },
    })?.text;
    expect(text).toBe('Undo of "Import" was not applied: Omar changed it at the same moment.');
  });

  test("a document in the place of the whole one is told to both, once", () => {
    const deleted = { kind: "diagram", name: "Shop" };
    expect(textsOf(omarReplaced({ deleted }, { deleted, field: "name", before: "mail" }))).toEqual([
      "Omar replaced the whole diagram at the same moment, with your changes.",
    ]);
    expect(textsOf(mineReplaced({ ...typeChange, deleted }))).toEqual([
      "Omar changed the diagram at the same moment. Yours took the place of all of it.",
    ]);
    expect(notApplied({ code: "not_found", deleted, details: { user_id: "omar" } })?.text).toBe(
      '"Column users.email changed" was not applied: Omar replaced the whole diagram.',
    );
  });
});

describe("RT-07.6 a version that somebody restored", () => {
  function restoredBy(userName: string | null, changes: Partial<LiveReceived> = {}) {
    const message: LiveBatchMessage = {
      ...batchAt(6, "theirs", { user_id: "omar", user_name: userName }),
      operations: [{ op: "document.replace", json: "{}", restored_version: "Before launch" }],
      schema_change: undefined,
    };
    return conflictsOf({ message, notApplied: [], isOwn: false, replaced: [], ...changes }, people);
  }

  test("is told by its name, also to somebody whose changes met nothing", () => {
    expect(textsOf(restoredBy("Omar"))).toEqual(["Omar restored the version Before launch."]);
    expect(textsOf(restoredBy(" "))).toEqual(["Somebody restored the version Before launch."]);
    expect(restoredBy("Omar", { isOwn: true })).toEqual([]);
  });

  test("is one sentence for everything that went with it, and keeps what was written", () => {
    const deleted = { kind: "diagram", name: "Shop" };
    const replaced = [
      { ...typeChange, user_id: "sara", deleted },
      { ...typeChange, user_id: "sara", deleted, field: "comment", before: "My comment" },
    ];
    expect(restoredBy("Omar", { replaced })).toEqual([
      {
        text: "Omar restored the version Before launch.",
        lostText: "My comment",
        isLostTextUnsaid: true,
      },
    ]);
  });
});

describe("the notice", () => {
  test("has the first in full, how many more there are, and every text that is lost", () => {
    const words = conflictNoticeWords([
      { text: "One.", lostText: "a".repeat(100), isLostTextUnsaid: true },
      { text: "Two.", lostText: "second" },
      { text: "Three.", lostText: null },
    ]);
    expect(words.title).toBe("One. And 2 more.");
    expect(words.description).toBe(`You wrote: ${"a".repeat(80)}...`);
    expect(words.lostText).toBe(`${"a".repeat(100)}\n\nsecond`);
  });

  test("a name with HTML in it is text", () => {
    const message = batchAt(6, "theirs", { user_id: "omar", user_name: "<b>Omar</b>" });
    const replaced = [{ ...typeChange, user_id: "sara" }];
    const [conflict] = conflictsOf({ message, notApplied: [], isOwn: false, replaced }, people);
    expect(conflict?.text).toMatch(/^<b>Omar<\/b> set the type of users\.email/);
  });
});
