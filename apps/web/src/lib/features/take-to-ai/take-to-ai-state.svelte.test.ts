// The text of Take to your AI with a source that answers when the test says so; the real core and the
// dialog are in tests/e2e/take-to-ai.spec.ts.
import type { Scope } from "@dbtablesketch/core-protocol";
import { answerText } from "@dbtablesketch/core-protocol/link-prompts";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { selectionToTakeOf } from "./take-to-ai-source.ts";
import { rereadMilliseconds, TakeToAiState } from "./take-to-ai-state.svelte.ts";

type Reading = {
  scope: Scope;
  answer: (schemaText: string) => Promise<void>;
  fail: (reason: string) => Promise<void>;
};

function openState() {
  const readings: Reading[] = [];
  const state = new TakeToAiState(() => ({
    dialect: "postgresql",
    readSchema: (scope) =>
      new Promise((resolve, reject) => {
        const settled = () => vi.advanceTimersByTimeAsync(0).then(() => undefined);
        readings.push({
          scope,
          answer: (schemaText) => {
            resolve(schemaText);
            return settled();
          },
          fail: (reason) => {
            reject(new Error(reason));
            return settled();
          },
        });
      }),
  }));
  return { state, readings };
}

const shownText = (state: TakeToAiState) => state.textParts?.join("") ?? null;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TakeToAiState", () => {
  test("AI-10.2 the text is the question, how to answer and the schema", async () => {
    const { state, readings } = openState();
    state.show("all");
    expect(shownText(state)).toBeNull();
    expect(state.tokenCount).toBeNull();
    await readings[0]!.answer("# Shop\n");
    state.question = "Which tables for gift cards?";
    expect(shownText(state)).toBe(
      answerText({
        question: "Which tables for gift cards?",
        dialect: "postgresql",
        schemaText: "# Shop\n",
      }),
    );
  });

  test("AI-10.1 the tokens are the characters divided by 4", async () => {
    const { state, readings } = openState();
    state.show("all");
    await readings[0]!.answer("# Shop\n");
    expect(state.tokenCount).toBe(Math.ceil(shownText(state)!.length / 4));
  });

  test("AI-10.1 another scope takes the text away, and a late answer for the first is passed over", async () => {
    const { state, readings } = openState();
    state.show("all");
    state.show({ ids: ["users"] });
    expect(readings.map(({ scope }) => scope)).toEqual(["all", { ids: ["users"] }]);
    await readings[1]!.answer("# Users\n");
    await readings[0]!.answer("# Everything\n");
    expect(state.textParts?.[1]).toBe("# Users\n");
    state.show("all");
    expect(shownText(state)).toBeNull();
  });

  test("AI-10.2 it follows the diagram, at most once a second and never twice at once", async () => {
    const { state, readings } = openState();
    state.show("all");
    state.noteChange();
    await vi.advanceTimersByTimeAsync(rereadMilliseconds);
    expect(readings).toHaveLength(1);
    await readings[0]!.answer("# First\n");
    await vi.advanceTimersByTimeAsync(rereadMilliseconds - 1);
    expect(readings).toHaveLength(1);
    state.noteChange();
    await vi.advanceTimersByTimeAsync(1);
    expect(readings).toHaveLength(2);
    // The text stays until the new one is there.
    expect(state.textParts?.[1]).toBe("# First\n");
    await readings[1]!.answer("# Second\n");
    expect(state.textParts?.[1]).toBe("# Second\n");
    await vi.advanceTimersByTimeAsync(rereadMilliseconds * 5);
    expect(readings).toHaveLength(2);
  });

  test("AI-10.2 a schema that cannot be written says why, and the next one takes the reason away", async () => {
    const { state, readings } = openState();
    state.show("all");
    await readings[0]!.fail("The export stopped");
    expect(state.problem).toBe("The export stopped");
    expect(shownText(state)).toBeNull();
    state.noteChange();
    await vi.advanceTimersByTimeAsync(rereadMilliseconds);
    await readings[1]!.answer("# Shop\n");
    expect(state.problem).toBeNull();
    expect(state.textParts?.[1]).toBe("# Shop\n");
  });

  test("AI-10.3 a closed dialog reads nothing any more", async () => {
    const { state, readings } = openState();
    state.show("all");
    await readings[0]!.answer("# Shop\n");
    state.noteChange();
    state.stop();
    state.noteChange();
    await vi.advanceTimersByTimeAsync(rereadMilliseconds * 5);
    expect(readings).toHaveLength(1);
  });
});

test("AI-10.1 a selected group counts with its tables, each table once", () => {
  type Index = Parameters<typeof selectionToTakeOf>[1];
  const kinds: Record<string, string> = {
    users: "table",
    orders: "table",
    sales: "group",
    hint: "note",
    line: "relationship",
  };
  const index = {
    get: (id: string) => (kinds[id] ? { id, kind: kinds[id] } : undefined),
    tablesOf: (groupId: string) => (groupId === "sales" ? [{ id: "orders" }, { id: "items" }] : []),
  } as unknown as Index;
  expect(selectionToTakeOf(["orders", "users", "sales", "hint", "line", "gone"], index)).toEqual({
    ids: ["orders", "users", "sales", "hint"],
    tableCount: 3,
    groupCount: 1,
    noteCount: 1,
  });
  expect(selectionToTakeOf([], index).ids).toEqual([]);
});
