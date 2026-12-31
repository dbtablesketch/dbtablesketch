// What the review says of a proposal that does not fit (PR-05.2), in the names people know.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { CoreRequestError } from "#lib/core";
import type { ProposalPatch } from "#lib/server-api/proposals-client.ts";

import { describeMisfit, firstNames, operationText, reviewRequestOf } from "./proposal-review.ts";

const firstChanges: ProposalPatch["first_changes"] = {
  added: [{ kind: "column", id: "discount-id", table_id: "orders-id", name: "discount" }],
  changed: [{ kind: "table", id: "orders-id", name: "orders", changes: [] }],
  removed: [{ kind: "relationship", id: "line-id", name: null }],
  schemas: { added: [], changed: [], removed: [{ kind: "schema", id: "old-id", name: "old" }] },
};
const nameOf = firstNames(firstChanges);

const addDiscount: Operation = {
  op: "column.add",
  table_id: "orders-id",
  column: { id: "discount-id", name: "discount" },
};

test("PR-05.2 the names of when it was sent are known, a column's with its table's", () => {
  expect(["orders-id", "discount-id", "old-id", "line-id", "nobody"].map(nameOf)).toEqual([
    "orders",
    "orders.discount",
    "old",
    null,
    null,
  ]);
});

test("PR-05.2 a deleted table is named with what was to be done", () => {
  const error = new CoreRequestError(
    "not_found",
    "Table orders-id does not exist",
    "patch.review",
    { op_index: 0, id: "orders-id" },
  );
  expect(describeMisfit({ operation: addDiscount, error, nameOf })).toBe(
    "Add column discount: the table orders was deleted.",
  );
});

test("PR-05.2 another reason is told in the core's words, and so is an object nobody knows", () => {
  const update: Operation = { op: "column.update", id: "discount-id", set: { primary_key: true } };
  const hasKey = new CoreRequestError(
    "conflict",
    "Table orders already has a primary key (its column id); a table can have only one",
    "patch.review",
    { op_index: 0, id: "orders-id" },
  );
  expect(describeMisfit({ operation: update, error: hasKey, nameOf })).toBe(
    "Change column orders.discount: Table orders already has a primary key (its column id); a table can have only one.",
  );
  const unknown = new CoreRequestError("not_found", "Table x does not exist", "patch.review", {
    op_index: 0,
    id: "x",
  });
  expect(describeMisfit({ operation: addDiscount, error: unknown, nameOf })).toBe(
    "Add column discount: Table x does not exist.",
  );
});

test("PR-05.2 every kind of operation has words", () => {
  const operations: [Operation, string][] = [
    [{ op: "table.delete", id: "orders-id" }, "Delete table orders"],
    [{ op: "column.move", id: "discount-id", index: 0 }, "Move column orders.discount"],
    [{ op: "relationship.swap", id: "line-id" }, "Swap the ends of relationship"],
    [{ op: "note.add", note: { id: "note-id", content: "Hello" } }, "Add note"],
    [{ op: "layout.move", moves: [] }, "Change the layout"],
    [{ op: "objects.delete", ids: ["orders-id"] }, "Change several objects"],
  ];
  for (const [operation, text] of operations) {
    expect(operationText(operation, nameOf)).toBe(text);
  }
});

test("PR-03.6 its request keeps the stored ids, opens without a fit and applies at the server", async () => {
  const applied: string[] = [];
  const request = reviewRequestOf({
    proposal: { title: "Add discounts" },
    patch: { ops: [addDiscount], first_changes: firstChanges },
    isApplyOffered: () => true,
    askBeforeApplying: () => Promise.resolve(false),
    apply: async (digest) => void applied.push(digest),
    signal: new AbortController().signal,
  });
  expect(request).toMatchObject({
    title: "Add discounts",
    operations: [addDiscount],
    hasOwnIds: true,
    isShownWithoutFit: true,
    firstChanges,
    changedNotice: "The diagram has changed. This is the proposal on the diagram as it is now.",
  });
  expect(await request.askBeforeApplying?.()).toBe(false);
  await request.applyReviewed?.({ answer: { digest: "seen" } } as Parameters<
    NonNullable<typeof request.applyReviewed>
  >[0]);
  expect(applied).toEqual(["seen"]);
});
