// The cards of findings and the tables that have a badge for them (AI-04.2, AI-04.3).
import { expect, test } from "vitest";

import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

import type { AssistantAnswer, AssistantFinding } from "./assistant-chat.ts";
import { findingCards, tablesWithFindings } from "./finding-badges.ts";

const finding = { title: "No index", reason: "Slow.", tableIds: ["posts"], unknownTables: [] };
const operations = [{ op: "table.delete" as const, id: "posts" }];

function answer(id: string, findings?: AssistantFinding[]): AssistantAnswer {
  return {
    id,
    author: "assistant",
    text: "",
    status: "finished",
    addedTableCount: 0,
    suggestion: null,
    leftOutReasons: [],
    ...(findings === undefined ? {} : { findings }),
  };
}

test("AI-04.3 only a finding whose change ran, about tables that are there, has a change", () => {
  const cards = findingCards([
    { ...finding, operations },
    finding,
    { ...finding, changeProblem: "It changes nothing." },
    { ...finding, operations, unknownTables: ["orders"] },
    { ...finding, isChangeLost: true },
  ]);
  expect(cards.map(({ hasChange, changeProblem }) => [hasChange, changeProblem])).toEqual([
    [true, null],
    [false, null],
    [false, "It changes nothing."],
    [false, null],
    [false, assistantMessages.isNotStored],
  ]);
});

test("AI-04.2 a table's badge counts its findings in the whole chat and leads to the first open one", () => {
  const [first, second] = findingCards([finding, { ...finding, tableIds: ["users", "posts"] }]);
  const messages = [
    { id: "question", author: "person" as const, text: "Review it." },
    answer("words"),
    answer("review", [{ ...first!, isDismissed: true }, second!]),
    answer("second-review", [first!]),
  ];
  expect(tablesWithFindings(messages, () => false)).toEqual([
    { tableId: "users", findingCount: 1, first: { answerId: "review", position: 1 } },
    { tableId: "posts", findingCount: 2, first: { answerId: "review", position: 1 } },
  ]);
  // One that the diagram has already is no open finding (AI-04.5).
  expect(tablesWithFindings(messages, ({ answerId }) => answerId === "review")).toEqual([
    { tableId: "posts", findingCount: 1, first: { answerId: "second-review", position: 0 } },
  ]);
});
