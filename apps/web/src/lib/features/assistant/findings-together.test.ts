// Which findings go together (AI-04.4), over a core that runs what the test lets it.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, test, vi } from "vitest";

import { answerCardMessages } from "#lib/i18n/answer-card-messages.ts";

import {
  changesTogether,
  whyNotTogether,
  type ChosenFinding,
  type RunChanges,
} from "./findings-together.ts";

const labels = answerCardMessages.findings;
const finding = (title: string, ...operations: Operation[]): ChosenFinding => ({
  title,
  changes: { operations, needsIds: false, names: { [title]: title } },
});
const setName = (id: string, name: string): Operation => ({
  op: "table.update",
  id,
  set: { name },
});
const deleteTable = (id: string): Operation => ({ op: "table.delete", id });
const addIndex = (id: string, columnId: string): Operation => ({
  op: "index.add",
  table_id: "orders",
  index: {
    id,
    name: id,
    kind: "index",
    method: null,
    comment: "",
    parts: [{ column_id: columnId, order: "asc" }],
  },
});

/** A core that refuses to change or delete a table which was deleted before. */
const run = () =>
  vi.fn<RunChanges>(async ({ operations }) => {
    const deletedIds = new Set<string>();
    for (const [operationIndex, operation] of operations.entries()) {
      if ("id" in operation && deletedIds.has(operation.id)) {
        return { problem: `Table ${operation.id} does not exist`, operationIndex };
      }
      if (operation.op === "table.delete") {
        deletedIds.add(operation.id);
      }
    }
    return null;
  });

test("AI-04.4 findings that have nothing to do with each other go together, in the order of their cards", async () => {
  const findings = [
    finding("Names", setName("a", "authors"), setName("b", "books")),
    finding("Unused", deleteTable("c")),
  ];
  const runChanges = run();
  expect(await whyNotTogether(findings, runChanges)).toBeNull();
  expect(runChanges).toHaveBeenCalledTimes(2);
  expect(changesTogether(findings)).toEqual({
    operations: [setName("a", "authors"), setName("b", "books"), deleteTable("c")],
    needsIds: false,
    names: { Names: "Names", Unused: "Unused" },
  });
});

test("AI-04.4 of many findings the two that do not go together are named, in either order", async () => {
  const others = ["x", "y", "z"].map((id) => finding(id, setName(id, `new ${id}`)));
  const rename = finding("Bad name", setName("a", "authors"));
  const remove = finding("Unused", deleteTable("a"));
  for (const [first, second] of [
    [rename, remove],
    [remove, rename],
  ] as const) {
    expect(await whyNotTogether([others[0]!, first, others[1]!, second, others[2]!], run())).toBe(
      labels.doNotGoTogether(first.title, second.title),
    );
  }
});

test("AI-04.4 two findings that give one field two values, or make one index twice, do not go together", async () => {
  const runChanges = run();
  const clash = labels.doNotGoTogether("First", "Second");
  const clashing: [Operation, Operation][] = [
    [setName("a", "authors"), setName("a", "writers")],
    [addIndex("one", "placed_at"), addIndex("two", "placed_at")],
    [
      { op: "relationship.swap", id: "line" },
      { op: "relationship.swap", id: "line" },
    ],
  ];
  for (const [first, second] of clashing) {
    expect(
      await whyNotTogether([finding("First", first), finding("Second", second)], runChanges),
    ).toBe(clash);
  }
  expect(runChanges).not.toHaveBeenCalled();
  // The same value, or another column, is no clash.
  expect(
    await whyNotTogether(
      [
        finding("First", setName("a", "authors"), addIndex("one", "placed_at")),
        finding("Second", setName("a", "authors"), addIndex("two", "status")),
      ],
      runChanges,
    ),
  ).toBeNull();
});

test("AI-04.4 one that does not fit any more is named alone, with the reason", async () => {
  const gone: RunChanges = async ({ operations }) => {
    const operationIndex = operations.findIndex((one) => "id" in one && one.id === "gone");
    return operationIndex === -1 ? null : { problem: "It is gone.", operationIndex };
  };
  const findings = [
    finding("First", setName("a", "authors")),
    finding("Late", deleteTable("gone")),
  ];
  expect(await whyNotTogether(findings, gone)).toBe(labels.doesNotFitAlone("Late", "It is gone."));
  expect(await whyNotTogether([findings[1]!], gone)).toBe(
    labels.doesNotFitAlone("Late", "It is gone."),
  );
});

test("AI-04.4 thirty findings take at most two runs and one for each before the one that fails", async () => {
  // Three together are too many, whichever two of them are.
  const threeAreTooMany = vi.fn<RunChanges>(async ({ operations }) =>
    operations.length > 29 ? { problem: "Too many", operationIndex: 29 } : null,
  );
  const findings = Array.from({ length: 30 }, (_, number) =>
    finding(`Finding ${number}`, setName(`table-${number}`, "new")),
  );
  expect(await whyNotTogether(findings, threeAreTooMany)).toBe(
    labels.doesNotGoWithOthers("Finding 29"),
  );
  expect(threeAreTooMany).toHaveBeenCalledTimes(31);
});
