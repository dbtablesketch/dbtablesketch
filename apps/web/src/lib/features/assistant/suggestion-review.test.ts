// What a suggestion hands to the review (AI-07.1, AI-08.1). The counts of a real answer of the core are
// in tests/server/assistant-suggestion.spec.ts.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, test, vi } from "vitest";

import type { ChangeReviewState } from "#lib/features/change-review/change-review-state.svelte.ts";

import type { AnswerChanges } from "./assistant-chat-state.svelte.ts";
import { createSuggestionReview } from "./suggestion-review.ts";
import { withoutPlaces } from "./without-places.ts";

const addTable = { op: "table.add", table: { id: "tags", name: "tags", columns: [] } } as Operation;
const move = (...ids: string[]): Operation => ({
  op: "layout.move",
  moves: ids.map((id) => ({ id, x: 10, y: 20 })),
});
const deleteUsers: Operation = { op: "table.delete", id: "users" };

test("AI-08.1 what a suggestion adds is placed anew, and what it moves stays moved", () => {
  expect(withoutPlaces([addTable, move("tags")])).toEqual([addTable]);
  expect(withoutPlaces([addTable, move("tags", "users")])).toEqual([addTable, move("users")]);
  expect(withoutPlaces([move("users"), deleteUsers])).toEqual([move("users"), deleteUsers]);
});

test("AI-07.3 a deleted object is named as it was when the question was asked", async () => {
  const file = new TextEncoder().encode(
    JSON.stringify({
      schema: {
        tables: [
          { id: "users", name: "users", columns: [{ id: "email", name: "email" }], indexes: [] },
          { id: "orders", name: "orders", columns: [], indexes: [] },
        ],
      },
    }),
  ).buffer as ArrayBuffer;
  const tryChanges = vi.fn<ChangeReviewState["tryChanges"]>(async () => ({ problem: "Gone." }));
  const review = createSuggestionReview({
    changeReview: () => ({
      show: vi.fn(),
      tryChanges,
      checkChanges: vi.fn(),
      applyListed: vi.fn(),
    }),
    readDiagram: async () => file,
  });
  const operations: Operation[] = [deleteUsers, { op: "column.delete", id: "email" }];
  const names = (await review.readNames())(operations);
  expect(names).toEqual({ users: "users", email: "users.email" });

  const changes: AnswerChanges = { operations, needsIds: false, names };
  expect(await review.reviewChanges(changes)).toEqual({ problem: "Gone." });
  const handedOver = tryChanges.mock.calls[0]![0];
  expect(handedOver.hasOwnIds).toBe(true);
  expect(handedOver.nameOf?.("email")).toBe("users.email");
  expect(handedOver.nameOf?.("toString")).toBeNull();
});
