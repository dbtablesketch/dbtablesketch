// What a review lists and says (PR-03.2, PR-03.4, AI-08) on a pair the core's `diff` is proven on,
// with the parts only `patch.review` answers. The page is in tests/e2e/change-review-preview.spec.ts.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";

import {
  comparePair,
  pairNames,
  readPairSide,
} from "#lib/features/version-history/compare/compare-fixtures.ts";

import { effectsOf } from "./change-effects.ts";
import ChangeLosses from "./change-losses.svelte";
import ChangeReviewBar from "./change-review-bar.svelte";
import ChangeReviewList from "./change-review-list.svelte";
import { meantChanges } from "./meant-changes.ts";
import {
  reviewedChanges,
  type PatchReview,
  type ReviewEntryRow,
  type ReviewedChanges,
} from "./reviewed-changes.ts";

const doNothing = () => {};

const emptyAnswer: PatchReview = {
  bytes: new ArrayBuffer(0),
  added: [],
  changed: [],
  removed: [],
  schemas: { added: [], changed: [], removed: [] },
  layout_changes: [],
  edited_since: [],
  digest: "",
  new_issues: { errors: [], warnings: [] },
  solved_issues: { errors: [], warnings: [] },
  ops: [],
};

function readDifference(pairName: string): Pick<PatchReview, "added" | "changed" | "removed"> {
  return JSON.parse(
    readFileSync(
      new URL(
        `../../../../../../packages/core-protocol/fixtures/document-diff/${pairName}.diff.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}

function reviewPair(pairName: string, others: Partial<PatchReview> = {}): Promise<ReviewedChanges> {
  return reviewedChanges({
    base: readPairSide(pairName, "base"),
    answer: {
      ...emptyAnswer,
      bytes: readPairSide(pairName, "other"),
      ...readDifference(pairName),
      ...others,
    },
  });
}

const entriesOf = (changes: ReviewedChanges, areLayoutChangesShown = false): ReviewEntryRow[] =>
  changes.rows(areLayoutChangesShown).filter((row) => row.type !== "heading");

const sentencesOf = (changes: ReviewedChanges, areLayoutChangesShown = false): string[] =>
  entriesOf(changes, areLayoutChangesShown).map((row) => changes.textOf(row).sentence);

const auditEventsMoved: PatchReview["layout_changes"] = [
  { kind: "table", id: "audit_events", name: "audit_events", change: "position" },
];

describe("the review of the online shop pair", async () => {
  const changes = await reviewPair("online-shop", { layout_changes: auditEventsMoved });

  test("PR-03.2 the counts are those of the answer, and each change is a step once", () => {
    expect(changes.counts).toEqual({ added: 9, changed: 9, removed: 6 });
    const entries = entriesOf(changes);
    expect(entries.filter(({ isStep }) => isStep)).toHaveLength(24);
    expect(new Set(entries.map(({ key }) => key)).size).toBe(entries.length);
  });

  test("PR-03.2 a change says its old and its new value", () => {
    const linesOf = (name: string) => {
      const row = entriesOf(changes).find((entry) => changes.textOf(entry).name === name);
      return row ? changes.textOf(row).lines : null;
    };
    expect(linesOf("email_address")).toContain("email renamed to email_address");
    expect(linesOf("price_cents")?.[0]).toMatch(/^price_cents: \w+ to bigint$/);
    expect(linesOf("last_seen_at")).toEqual([]);
  });

  test("PR-03.2 a change is found on the canvas, a removed one too", () => {
    const placeOf = (sentence: string) => {
      const row = entriesOf(changes).find((entry) => changes.textOf(entry).sentence === sentence);
      return row && changes.textOf(row).place;
    };
    expect(placeOf("Column last_seen_at in users, added")).toEqual({
      objectIds: ["users"],
      columnId: "users.last_seen_at",
    });
    expect(placeOf("Table archived_orders, removed")).toEqual({ objectIds: ["archived_orders"] });
  });

  test("PR-03.4 layout changes are counted at all times and listed when they are asked for", () => {
    expect(changes.layoutChangeCount).toBe(1);
    expect(sentencesOf(changes)).not.toContain("Table audit_events, moved");
    expect(sentencesOf(changes, true)).toContain("Table audit_events, moved");
  });
});

test("VH-05.2 the drawn document is the one compare mode draws, and both sides stay as they are", async () => {
  for (const pairName of pairNames) {
    const { comparison } = await reviewPair(pairName);
    const compared = comparePair(pairName);
    expect(comparison.document, pairName).toEqual(compared.document);
    expect(comparison.base, pairName).toEqual(compared.base);
    expect(comparison.other, pairName).toEqual(compared.other);
    expect(comparison.changes, pairName).toEqual(compared.changes);
  }
});

describe("PR-03.7 the file the review opens", () => {
  const readFile = (bytes: ArrayBuffer): Diagram => JSON.parse(new TextDecoder().decode(bytes));

  test("PR-03.7 it is the core's own while nothing was removed, and says what is drawn", async () => {
    const bytes = readPairSide("online-shop", "other");
    const { comparison, drawnFile } = await reviewPair("online-shop", { removed: [], bytes });
    expect(drawnFile).toBe(bytes);
    expect(readFile(bytes)).toEqual(comparison.document);
  });

  test("PR-03.7 with something removed, or with the text of code mode, the page writes it", async () => {
    expect((await reviewPair("online-shop")).drawnFile).toBeNull();
    const withText = { ...readFile(readPairSide("online-shop", "other")), dbml_text: "Table a {}" };
    const bytes = new TextEncoder().encode(JSON.stringify(withText)).buffer as ArrayBuffer;
    const { comparison, drawnFile } = await reviewPair("online-shop", { removed: [], bytes });
    expect(drawnFile).toBeNull();
    expect(comparison.document.dbml_text).toBeNull();
  });
});

describe("what only a review has", () => {
  test("PR-03.5 named schemas are listed and counted, a renamed one with both names", async () => {
    const changes = await reviewPair("same", {
      schemas: {
        added: [{ kind: "schema", id: "billing", name: "billing" }],
        changed: [
          {
            kind: "schema",
            id: "archive",
            name: "old",
            changes: [{ field: "name", before: "archive", after: "old" }],
          },
        ],
        removed: [{ kind: "schema", id: "sales", name: "sales" }],
      },
    });
    expect(changes.counts).toEqual({ added: 1, changed: 1, removed: 1 });
    expect(changes.isEmpty).toBe(false);
    expect(sentencesOf(changes)).toEqual([
      "Schema billing, added",
      "Schema old, changed",
      "Schema sales, removed",
    ]);
    expect(changes.textOf(entriesOf(changes)[1]!).lines).toEqual(["archive renamed to old"]);
  });

  test("PR-03.4 a review of layout changes alone is not empty, and one of nothing is", async () => {
    expect((await reviewPair("same")).isEmpty).toBe(true);
    const moved = await reviewPair("online-shop", {
      bytes: readPairSide("online-shop", "base"),
      added: [],
      changed: [],
      removed: [],
      layout_changes: auditEventsMoved,
    });
    expect(moved.isEmpty).toBe(false);
    expect(moved.rows(false)).toEqual([]);
    expect(entriesOf(moved, true)).toHaveLength(1);
  });

  test("AI-08.1 the issues that come and go are listed with their place, and are no steps", async () => {
    const changes = await reviewPair("online-shop", {
      new_issues: {
        errors: [],
        warnings: [
          {
            code: "foreign_key_without_index",
            message: "wishlists.user_id is a foreign key without an index",
            object_ids: ["wishlists", "wishlists.user_id"],
          },
        ],
      },
      solved_issues: {
        errors: [
          {
            code: "table_without_columns",
            message: "archived_orders has no columns",
            object_ids: ["archived_orders"],
          },
        ],
        warnings: [],
      },
    });
    const headings = changes
      .rows(false)
      .flatMap((row) => (row.type === "heading" ? row.section : []));
    expect(headings.slice(-2)).toEqual(["newIssues", "solvedIssues"]);
    const issues = entriesOf(changes).filter(({ type }) => type === "issue");
    expect(issues.map(({ isStep }) => isStep)).toEqual([false, false]);
    expect(changes.textOf(issues[0]!)).toMatchObject({
      kind: "Warning",
      place: { objectIds: ["wishlists"], columnId: "wishlists.user_id" },
    });
    expect(changes.textOf(issues[1]!)).toMatchObject({
      kind: "Error",
      place: { objectIds: ["archived_orders"] },
    });
  });
});

describe("what gets lost", async () => {
  const changes = await reviewPair("online-shop");

  test("AI-05.2 it is counted and named by kind, with what goes along with a table", () => {
    expect(changes.losses(Infinity)).toEqual([
      { kind: "table", count: 2, texts: ["user_profiles", "archived_orders"] },
      {
        kind: "column",
        count: 5,
        texts: [
          "users.phone",
          "user_profiles.user_id",
          "user_profiles.display_name",
          "user_profiles.avatar_url",
          "user_profiles.birthday",
        ],
      },
      { kind: "relationship", count: 1, texts: ["user_profiles.user_id to users.id"] },
    ]);
  });

  test("AI-05.2 a long list has the whole count with its first names", () => {
    const columns = changes.losses(2).find(({ kind }) => kind === "column");
    expect(columns).toEqual({
      kind: "column",
      count: 5,
      texts: ["users.phone", "user_profiles.user_id"],
    });
    const { body } = render(ChangeLosses, {
      props: { losses: changes.losses(2), onShowAll: doNothing },
    });
    expect(body).toContain("and 3 more");
    expect(body).toContain("Show all names");
    const whole = render(ChangeLosses, {
      props: { losses: changes.losses(5), onShowAll: doNothing },
    });
    expect(whole.body).not.toContain("Show all names");
  });

  test("AI-05.2 a renamed object is no loss", () => {
    const renamed = changes.comparison.changes.find(({ object }) => object.id === "users.email");
    expect(renamed?.mark).toBe("changed");
    const names = changes.losses(Infinity).flatMap(({ texts }) => texts);
    expect(names).not.toContain("users.email");
  });

  test("AI-05.3 a message has the first issues with their severity, errors first", () => {
    const issue = (message: string) => ({ code: "any", message, object_ids: [] });
    const base = JSON.parse(new TextDecoder().decode(readPairSide("same", "base"))) as Diagram;
    const effects = effectsOf(base, {
      ...emptyAnswer,
      new_issues: {
        errors: [issue("Two tables are named users")],
        warnings: Array.from({ length: 30 }, (_, position) => issue(`Warning ${position}`)),
      },
    });
    expect(effects.losses).toEqual([]);
    expect(effects.newIssues.count).toBe(31);
    expect(effects.newIssues.texts).toHaveLength(20);
    expect(effects.newIssues.texts.slice(0, 2)).toEqual([
      "Error: Two tables are named users",
      "Warning: Warning 0",
    ]);
    expect(effects.solvedIssues).toEqual({ count: 0, texts: [] });
  });
});

describe("what somebody else changed since", async () => {
  const typeOf = (name: string) => ({ name, params: [], array_dims: 0 });
  const changes = await reviewPair("online-shop", {
    edited_since: [
      {
        kind: "column",
        id: "users.email",
        table_id: "users",
        name: "email",
        changes: [{ field: "name", before: "mail", now: "email" }],
      },
      {
        kind: "column",
        id: "products.price_cents",
        table_id: "products",
        name: "price_cents",
        changes: [{ field: "type", before: typeOf("smallint"), now: typeOf("integer") }],
      },
    ],
  });
  const textOf = (name: string) => {
    const row = entriesOf(changes).find((entry) => changes.textOf(entry).name === name);
    return row && changes.textOf(row);
  };

  test("PR-05.3 a change says the value then, now and proposed", () => {
    expect(changes.isEditedSince).toBe(true);
    expect(textOf("email_address")).toMatchObject({
      sinceLines: ["Since it was sent, mail renamed to email"],
    });
    expect(textOf("price_cents")?.sinceLines).toEqual([
      "Since it was sent, price_cents: smallint to integer",
    ]);
    expect(textOf("price_cents")?.lines[0]).toMatch(/ to bigint$/);
    expect(textOf("last_seen_at")?.sinceLines).toEqual([]);
  });

  test("PR-05.3 the list has the label at these changes alone", async () => {
    const { body } = render(ChangeReviewList, {
      props: { changes, rows: changes.rows(false), currentKey: null, onChoose: doNothing },
    });
    expect(body.match(/data-edited-since/g)).toHaveLength(2);
    expect((await reviewPair("online-shop")).isEditedSince).toBe(false);
  });
});

describe("Hide unchanged", () => {
  test("PR-03.3 what changes stays, with the tables that its lines end at and what a row leads to", async () => {
    const changes = await reviewPair("online-shop", { layout_changes: auditEventsMoved });
    const hiddenIds = changes.unchangedIds();
    const { marks, document } = changes.comparison;
    for (const mark of [marks.table, marks.relationship, marks.group, marks.note]) {
      for (const id of mark.keys()) {
        expect(hiddenIds.has(id), id).toBe(false);
      }
    }
    const linesOfChanged = document.schema.relationships.filter(
      ({ from, to }) => marks.table.has(from.table_id) || marks.table.has(to.table_id),
    );
    expect(linesOfChanged.length).toBeGreaterThan(0);
    for (const { id, from, to } of linesOfChanged) {
      expect([id, from.table_id, to.table_id].filter((shown) => hiddenIds.has(shown))).toEqual([]);
    }
    expect(hiddenIds.has("audit_events")).toBe(false);
    expect((await reviewPair("online-shop")).unchangedIds().has("audit_events")).toBe(true);
  });
});

test("PR-03.2 a new table says how many sample rows it has", async () => {
  const other = JSON.parse(new TextDecoder().decode(readPairSide("online-shop", "other"))) as {
    schema: { tables: { id: string; columns: { id: string }[]; records: unknown }[] };
  };
  const wishlists = other.schema.tables.find(({ id }) => id === "wishlists")!;
  wishlists.records = { columns: [wishlists.columns[0]!.id], rows: [["1"], ["2"]] };
  const changes = await reviewPair("online-shop", {
    bytes: new TextEncoder().encode(JSON.stringify(other)).buffer as ArrayBuffer,
  });
  const row = entriesOf(changes).find((entry) => changes.textOf(entry).name === "wishlists")!;
  expect(changes.textOf(row).detail).toMatch(/^\d+ columns, 2 sample rows$/);
});

describe("changes that do not run", async () => {
  const changes = await meantChanges({
    base: readPairSide("online-shop", "base"),
    listed: {
      added: [
        { kind: "column", id: "gone.email", table_id: "gone", name: "email" },
        { kind: "table", id: "vendors", name: "vendors" },
        { kind: "column", id: "vendors.id", table_id: "vendors", name: "id" },
      ],
      changed: [
        { kind: "table", id: "gone", name: "contacts", changes: [] },
        {
          kind: "column",
          id: "users.email",
          table_id: "users",
          name: "email_address",
          changes: [{ field: "name", before: "email", after: "email_address" }],
        },
        {
          kind: "column",
          id: "gone.phone",
          table_id: "gone",
          name: "phone",
          changes: [{ field: "nullable", before: false, after: true }],
        },
      ],
      removed: [{ kind: "relationship", id: "gone->users", name: "contact_user" }],
      schemas: { added: [], changed: [], removed: [] },
    },
  });

  test("PR-05.2 the list says what was meant, also of what is gone", () => {
    expect(sentencesOf(changes)).toEqual([
      "Table vendors, added",
      "Table contacts, changed",
      "Column email in contacts, added",
      "Column phone in contacts, changed",
      "Table users, changed",
      "Column email_address in users, changed",
      "Relationship contact_user, removed",
    ]);
    expect(changes.counts).toEqual({ added: 2, changed: 2, removed: 1 });
    const lines = entriesOf(changes).flatMap((row) => changes.textOf(row).lines);
    expect(lines).toEqual(["allows NULL: no to yes", "email renamed to email_address"]);
  });

  test("PR-05.2 the diagram is drawn as it is", () => {
    const { marks, document } = changes.comparison;
    expect(Object.values(marks).every((mark) => mark.size === 0)).toBe(true);
    expect(document.schema.tables.some(({ id }) => id === "vendors")).toBe(false);
    expect(changes.unchangedIds().size).toBe(0);
  });
});

describe("the list and the bar", async () => {
  const changes = await reviewPair("online-shop", { layout_changes: auditEventsMoved });

  test("PR-03.1 a row says in words what its color and sign say", () => {
    const { body } = render(ChangeReviewList, {
      props: { changes, rows: changes.rows(false), currentKey: null, onChoose: doNothing },
    });
    for (const [mark, word] of [
      ["added", "Added"],
      ["changed", "Changed"],
      ["removed", "Removed"],
    ]) {
      expect(body).toContain(`data-change="${mark}"`);
      expect(body).toContain(`<span class="sr-only">${word}</span>`);
    }
  });

  test("AI-07.3 Apply that is disabled says why", () => {
    const refusal = "users is not in the diagram any more";
    const { body } = render(ChangeReviewBar, {
      props: {
        title: "Add wishlists",
        changes,
        isLoading: false,
        currentStep: null,
        stepCount: 24,
        areLayoutChangesShown: false,
        onShowLayoutChanges: doNothing,
        refusal,
        notice: null,
        canApply: false,
        isApplying: false,
        onPrevious: doNothing,
        onNext: doNothing,
        onApply: doNothing,
        onClose: doNothing,
      },
    });
    const [applyButton = ""] =
      body.match(/<button(?:(?!<button)[\s\S])*?Apply[\s\S]*?<\/button>/) ?? [];
    const [, reasonId = ""] = /aria-describedby="([^"]+)"/.exec(applyButton) ?? [];
    expect(applyButton).toMatch(/\sdisabled(?:=""|\s|>)/);
    expect(reasonId).not.toBe("");
    expect(body).toMatch(new RegExp(`id="${reasonId}"[^>]*>[\\s\\S]*?${refusal}`));
  });
});
