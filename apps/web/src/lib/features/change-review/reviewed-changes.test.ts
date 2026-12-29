// What a review lists and says (PR-03.2, PR-03.4, AI-08) on a pair the core's `diff` is proven on,
// with the parts only `patch.review` answers. The page is in tests/e2e/change-review-preview.spec.ts.
import { readFileSync } from "node:fs";

import { render } from "svelte/server";
import { describe, expect, test } from "vitest";

import { readPairSide } from "#lib/features/version-history/compare/compare-fixtures.ts";

import ChangeReviewBar from "./change-review-bar.svelte";
import ChangeReviewList from "./change-review-list.svelte";
import {
  reviewedChanges,
  type PatchReview,
  type ReviewEntryRow,
  type ReviewedChanges,
} from "./reviewed-changes.ts";

const doNothing = () => {};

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

function reviewPair(pairName: string, others: Partial<PatchReview> = {}): ReviewedChanges {
  return reviewedChanges({
    base: readPairSide(pairName, "base"),
    answer: {
      bytes: readPairSide(pairName, "other"),
      ...readDifference(pairName),
      schemas: { added: [], changed: [], removed: [] },
      layout_changes: [],
      edited_since: [],
      digest: "",
      new_issues: { errors: [], warnings: [] },
      solved_issues: { errors: [], warnings: [] },
      ops: [],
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

describe("the review of the online shop pair", () => {
  const changes = reviewPair("online-shop", { layout_changes: auditEventsMoved });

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

describe("what only a review has", () => {
  test("PR-03.5 named schemas are listed and counted, a renamed one with both names", () => {
    const changes = reviewPair("same", {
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

  test("PR-03.4 a review of layout changes alone is not empty, and one of nothing is", () => {
    expect(reviewPair("same").isEmpty).toBe(true);
    const moved = reviewPair("online-shop", {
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

  test("AI-08.1 the issues that come and go are listed with their place, and are no steps", () => {
    const changes = reviewPair("online-shop", {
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

describe("the list and the bar", () => {
  const changes = reviewPair("online-shop", { layout_changes: auditEventsMoved });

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
