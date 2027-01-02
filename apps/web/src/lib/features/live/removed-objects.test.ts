// Which notice somebody gets when another person deletes what they have open (RT-01.8), and that one's
// own changes give none.
import type { Id, LiveBatchMessage } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { batchAt } from "./live-session-steps.ts";
import { removalSentence, type RemovalNotice, type RemovedKind } from "./removal-notice.ts";
import { RemovedObjects } from "./removed-objects.ts";

const kinds = new Map<Id, RemovedKind>([
  ["users", "table"],
  ["orders", "table"],
  ["accounts", "group"],
  ["reminder", "note"],
]);

function openWith(changes: {
  selectedIds?: Id[];
  columnId?: Id;
  relationshipId?: Id;
  listedId?: Id;
  discussedId?: Id;
  typedText?: string;
  isOwnChangePending?: boolean;
}) {
  const notices: RemovalNotice[] = [];
  const toldDeleters: string[] = [];
  const removed = new RemovedObjects({
    kindOf: (id) => kinds.get(id),
    selectedIds: () => changes.selectedIds ?? [],
    selectedColumnId: () => changes.columnId ?? null,
    selectedRelationshipId: () => changes.relationshipId ?? null,
    isOpenInList: (id) => id === changes.listedId,
    discussedIds: () => (changes.discussedId === undefined ? [] : [changes.discussedId]),
    tellWhoDeleted: (discussedId, person) => toldDeleters.push(`${person}: ${discussedId}`),
    isOwnChangePending: () => changes.isOwnChangePending ?? false,
    takeTypedText: () => changes.typedText ?? null,
    show: (notice) => notices.push(notice),
  });
  return { removed, notices, toldDeleters };
}

function omarDeletes(...ids: Id[]): LiveBatchMessage {
  return {
    ...batchAt(5, "batch", { user_id: "omar", user_name: "Omar" }),
    operations: ids.map((id) => ({ op: "table.delete", id })),
    schema_change: undefined,
  };
}

const sentences = (notices: RemovalNotice[]) => notices.map(removalSentence);

test.each([
  [{ selectedIds: ["users"] }, "Omar deleted this table."],
  [{ selectedIds: ["accounts"] }, "Omar deleted this group."],
  [{ selectedIds: ["reminder"] }, "Omar deleted this note."],
  [{ listedId: "users" }, "Omar deleted this table."],
  [{ relationshipId: "line" }, "Omar deleted this relationship."],
  [{ columnId: "email" }, "Omar deleted this column."],
  [{ selectedIds: ["users"], columnId: "email" }, "Omar deleted this table."],
  [{ selectedIds: ["users", "orders"] }, "Omar deleted 2 of the objects you had selected."],
])("RT-01.8 %o: %s", (open, sentence) => {
  const { removed, notices } = openWith(open);
  removed.note({ removed: ["users", "orders", "accounts", "reminder", "line", "email"] });
  removed.tell(omarDeletes("users"), false);
  expect(sentences(notices)).toEqual([sentence]);
});

test("RT-01.8 what is not open goes without a notice", () => {
  const { removed, notices } = openWith({ selectedIds: ["orders"], typedText: "not about it" });
  removed.note({ removed: ["users"] });
  removed.tell(omarDeletes("users"), false);
  expect(notices).toEqual([]);
});

test("RT-01.8 a text that was being typed is in the notice", () => {
  const { removed, notices } = openWith({ selectedIds: ["users"], typedText: "customers" });
  removed.note({ removed: ["users"] });
  removed.tell(omarDeletes("users"), false);
  expect(notices.map((notice) => notice.typedText)).toEqual(["customers"]);
});

test("one's own deletion gives no notice, also when another person's change follows", () => {
  const { removed, notices } = openWith({ selectedIds: ["users"], isOwnChangePending: true });
  removed.note({ removed: ["users"] });
  removed.tell(omarDeletes("orders"), false);
  removed.note({ removed: ["users"] });
  removed.tell(omarDeletes("users"), true);
  // Nothing is left of it for the next message.
  removed.tell(omarDeletes("users"), false);
  expect(notices).toEqual([]);
});

test("another person's deletion is told while a change of one's own is on its way", () => {
  const { removed, notices } = openWith({ selectedIds: ["users"], isOwnChangePending: true });
  removed.note({ removed: ["users"] });
  removed.tell(omarDeletes("users"), false);
  expect(sentences(notices)).toEqual(["Omar deleted this table."]);
});

test("DS-05.5 who deleted what a first message is about is told to its field, without a notice", () => {
  const { removed, notices, toldDeleters } = openWith({ discussedId: "users" });
  removed.note({ removed: ["orders"] });
  removed.tell(omarDeletes("orders"), false);
  expect(toldDeleters).toEqual([]);
  removed.note({ removed: ["users"] });
  removed.tell(omarDeletes("users"), false);
  expect(toldDeleters).toEqual(["Omar: users"]);
  expect(notices).toEqual([]);
});

test("DS-05.5 one's own deletion of it is nobody else's", () => {
  const { removed, toldDeleters } = openWith({ discussedId: "users", isOwnChangePending: true });
  removed.note({ removed: ["users"] });
  removed.tell(omarDeletes("orders"), false);
  removed.note({ removed: ["users"] });
  removed.tell(omarDeletes("users"), true);
  expect(toldDeleters).toEqual([]);
});

test("a deleted account and a person without a name have words of their own", () => {
  for (const [person, sentence] of [
    [{ user_id: null, user_name: null }, "Deleted account deleted this table."],
    [{ user_id: "omar", user_name: "" }, "Somebody deleted this table."],
  ] as const) {
    const { removed, notices } = openWith({ selectedIds: ["users"] });
    removed.note({ removed: ["users"] });
    removed.tell({ ...omarDeletes("users"), ...person }, false);
    expect(sentences(notices)).toEqual([sentence]);
  }
});
