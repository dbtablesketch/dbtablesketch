// The answer in the dialog (AI-10.4 to AI-10.6) with an editor that answers when the test says so.
import type { Diagram, Operation } from "@dbtablesketch/core-protocol";
import { describe, expect, test, vi } from "vitest";

import type { ReviewOutcome } from "#lib/features/change-review/change-review-state.svelte.ts";

import { isForAnotherDiagram } from "./answer-ids.ts";
import { AnswerState } from "./answer-state.svelte.ts";
import type { AnswerPorts } from "./take-to-ai-source.ts";

const renameUsers: Operation = { op: "table.update", id: "users", set: { name: "customers" } };
const answerText = `Here:\n\n\`\`\`json\n${JSON.stringify({ version: 1, ops: [renameUsers] })}\n\`\`\`\n`;

const diagramWith = (...tableIds: string[]) =>
  ({
    id: "shop",
    schema: { tables: tableIds.map((id) => ({ id, columns: [{ id: `${id}.id` }] })) },
  }) as unknown as Diagram;

function openAnswer(diagram = diagramWith("users")) {
  let end: (outcome: ReviewOutcome) => void = () => undefined;
  const ports = {
    review: vi.fn<AnswerPorts["review"]>(() => new Promise((resolve) => (end = resolve))),
    readDiagram: vi.fn(() => Promise.resolve(diagram)),
    openImport: vi.fn(),
  };
  const editor = { mayEdit: true };
  const answer = new AnswerState(() => (editor.mayEdit ? ports : null));
  return { answer, ports, editor, endReview: (outcome: ReviewOutcome) => end(outcome) };
}

describe("the answer in the dialog", () => {
  test("AI-10.4 its changes go to the review, with the name of their undo step", async () => {
    const { answer, ports, endReview } = openAnswer();
    answer.text = answerText;
    const shown = answer.showChanges();
    expect(answer.isShowing).toBe(true);
    expect(ports.review).toHaveBeenCalledExactlyOnceWith({
      title: "Changes from an answer",
      operations: [renameUsers],
      undoLabel: "Apply changes from an answer",
    });
    // Asked twice, one review opens.
    await answer.showChanges();
    expect(ports.review).toHaveBeenCalledOnce();
    endReview({ outcome: "applied" });
    await shown;
    expect(answer.isShowing).toBe(false);
    expect(answer.text).toBe("");
    expect(answer.finding).toBeNull();
  });

  test("AI-10.4 a closed review leaves the answer as it was", async () => {
    const { answer, endReview } = openAnswer();
    answer.text = answerText;
    const shown = answer.showChanges();
    endReview({ outcome: "closed" });
    await shown;
    expect(answer.text).toBe(answerText);
    expect(answer.finding).toBeNull();
  });

  test("AI-10.5 a text above 10 MB is refused at once, and the one before stays", () => {
    const { answer, ports } = openAnswer();
    answer.text = answerText;
    answer.text = "a".repeat(10 * 1024 * 1024 + 1);
    expect(answer.text).toBe(answerText);
    expect(answer.finding).toEqual({
      kind: "refused",
      reason: "This answer is over the limit of 10 MB.",
    });
    expect(ports.review).not.toHaveBeenCalled();
    answer.text = "Something else";
    expect(answer.finding).toBeNull();
  });

  test("AI-10.5 refused changes give the reason, until the text is another one", async () => {
    const { answer, endReview } = openAnswer();
    answer.text = answerText;
    const shown = answer.showChanges();
    const reason = "Change 1 cannot be made: users is locked";
    endReview({ outcome: "refused", reason, operationIndex: 0 });
    await shown;
    expect(answer.finding).toEqual({ kind: "refused", reason });
    answer.text = "Something else";
    expect(answer.finding).toBeNull();
  });

  test("AI-10.5 an answer without changes opens no review", async () => {
    const { answer, ports } = openAnswer();
    answer.text = "The schema looks fine to me.";
    await answer.showChanges();
    expect(answer.finding).toEqual({ kind: "nothing" });
    answer.text = "  \n";
    await answer.showChanges();
    expect(answer.finding).toBeNull();
    expect(ports.review).not.toHaveBeenCalled();
  });

  test("AI-10.6 a refused answer about none of the diagram's objects belongs to another one", async () => {
    const { answer, endReview } = openAnswer(diagramWith("posts"));
    answer.text = answerText;
    const shown = answer.showChanges();
    const reason = "Change 1 cannot be made: Table users does not exist";
    endReview({ outcome: "refused", reason, operationIndex: 0 });
    await shown;
    expect(answer.finding).toEqual({
      kind: "refused",
      reason: "This answer belongs to another diagram.",
    });
  });

  test("AI-10.6 a review that cannot open now says so, whatever the ids are", async () => {
    const { answer, ports, endReview } = openAnswer(diagramWith("posts"));
    answer.text = answerText;
    const shown = answer.showChanges();
    endReview({ outcome: "refused", reason: "Other changes are reviewed.", operationIndex: null });
    await shown;
    expect(answer.finding).toEqual({ kind: "refused", reason: "Other changes are reviewed." });
    expect(ports.readDiagram).not.toHaveBeenCalled();
  });

  test("AI-10.6 for somebody who may not edit any more nothing is looked at", async () => {
    const { answer, ports, editor } = openAnswer();
    answer.text = answerText;
    editor.mayEdit = false;
    await answer.showChanges();
    expect(ports.review).not.toHaveBeenCalled();
    expect(answer.finding).toBeNull();
  });
});

describe("whether an answer is about another diagram", () => {
  const diagram = diagramWith("users", "orders");
  const column = { name: "id", type: { name: "uuid", params: [], array_dims: 0 } };

  test("AI-10.6 one id of this diagram is enough to belong to it", () => {
    const deleteCarts: Operation = { op: "table.delete", id: "carts" };
    expect(isForAnotherDiagram([deleteCarts], diagram)).toBe(true);
    expect(isForAnotherDiagram([deleteCarts, renameUsers], diagram)).toBe(false);
    expect(isForAnotherDiagram([{ op: "column.delete", id: "users.id" }], diagram)).toBe(false);
    expect(isForAnotherDiagram([{ op: "objects.delete", ids: ["carts"] }], diagram)).toBe(true);
    // The diagram's own id is nobody's reference.
    expect(isForAnotherDiagram([{ op: "table.delete", id: "shop" }], diagram)).toBe(true);
  });

  test("AI-10.6 what the answer adds itself does not count", () => {
    const addCarts = {
      op: "table.add",
      table: { id: "carts", name: "carts", columns: [{ id: "carts.id", ...column }] },
    } as Operation;
    const lineTo = (tableId: string) =>
      ({
        op: "relationship.add",
        relationship: {
          id: "line",
          kind: "many_to_one",
          from: { table_id: "carts", column_ids: ["carts.id"] },
          to: { table_id: tableId, column_ids: [`${tableId}.id`] },
        },
      }) as Operation;
    expect(isForAnotherDiagram([addCarts], diagram)).toBe(false);
    expect(isForAnotherDiagram([addCarts, lineTo("carts")], diagram)).toBe(false);
    expect(isForAnotherDiagram([addCarts, lineTo("people")], diagram)).toBe(true);
    expect(isForAnotherDiagram([addCarts, lineTo("users")], diagram)).toBe(false);
    const group = { id: "sales", name: "Sales" };
    expect(isForAnotherDiagram([{ op: "group.add", group, member_ids: ["posts"] }], diagram)).toBe(
      true,
    );
  });
});
