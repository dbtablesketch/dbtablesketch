// Whether the diagram has a finding's change already (AI-04.5), over a core that answers as the real one:
// an operation that adds an object which is there, or deletes one which is gone, does not run.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import type { CheckedChanges } from "#lib/features/change-review/change-review-state.svelte.ts";

import { isChangeThere } from "./change-is-there.ts";

const addIndex = (id: string) =>
  ({ op: "index.add", table_id: "orders", index: { id, parts: [] } }) as unknown as Operation;
const deleteTable = (id: string): Operation => ({ op: "table.delete", id });
const rename: Operation = { op: "table.update", id: "orders", set: { name: "purchases" } };

/** A diagram with these objects, and `orders` with this name. */
function diagramWith(objectIds: string[], ordersName = "orders") {
  const answered = (changedCount: number): CheckedChanges =>
    ({
      answer: {
        added: Array.from({ length: changedCount }),
        changed: [],
        removed: [],
        schemas: { added: [], changed: [], removed: [] },
        layout_changes: [],
      },
    }) as unknown as CheckedChanges;
  const failure = (index: number, code: string, objectId: string): CheckedChanges => ({
    problem: `${code} ${objectId}`,
    failed: { index, code, objectId },
  });
  return async (operations: readonly Operation[]): Promise<CheckedChanges> => {
    let changedCount = 0;
    for (const [index, operation] of operations.entries()) {
      if (operation.op === "index.add") {
        if (objectIds.includes(operation.index.id)) {
          return failure(index, "conflict", operation.index.id);
        }
        changedCount += 1;
      } else if (operation.op === "table.delete" || operation.op === "table.update") {
        if (!objectIds.includes(operation.id)) {
          return failure(index, "not_found", operation.id);
        }
        const isSame = operation.op === "table.update" && operation.set.name === ordersName;
        changedCount += isSame ? 0 : 1;
      }
    }
    return answered(changedCount);
  };
}

async function isThere(operations: Operation[], check: ReturnType<typeof diagramWith>) {
  return isChangeThere(operations, await check(operations), check);
}

test("AI-04.5 a change that would only be made again is there", async () => {
  expect(await isThere([rename], diagramWith(["orders"], "purchases"))).toBe(true);
  expect(await isThere([rename], diagramWith(["orders"]))).toBe(false);
});

test("AI-04.5 what was added is there, and what was deleted is gone", async () => {
  const operations = [addIndex("first"), deleteTable("coupons"), addIndex("second")];
  expect(await isThere(operations, diagramWith(["orders", "first", "second"]))).toBe(true);
  expect(await isThere(operations, diagramWith(["orders", "coupons"]))).toBe(false);
});

test("AI-04.5 a change of which only a part is there is not", async () => {
  const operations = [addIndex("first"), addIndex("second")];
  expect(await isThere(operations, diagramWith(["orders", "first"]))).toBe(false);
  expect(await isThere([addIndex("first"), rename], diagramWith(["orders", "first"]))).toBe(false);
});

test("AI-04.5 a change to something that was deleted does not fit, and is not there", async () => {
  expect(await isThere([rename], diagramWith([]))).toBe(false);
  expect(await isThere([addIndex("first"), rename], diagramWith(["first"]))).toBe(false);
});
