// The others' places in the code while batches come in (RT-02.4).
import type { LiveBatchMessage, TextChange } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { batchAt } from "#lib/features/live/live-session-steps.ts";

import { OtherCodePlaces } from "./other-code-places.ts";
import { tabOf } from "./person-tab-steps.ts";
import { listOtherCodeSelections, listPresentPeople } from "./present-people-list.ts";

function selectionsOf(...tabs: ReturnType<typeof tabOf>[]) {
  return listOtherCodeSelections(tabs, listPresentPeople(tabs, "own"));
}

const saraAt = (from: number, to: number, revision: number) =>
  selectionsOf(tabOf("sara-1", "sara", { code_selection: { from, to }, code_revision: revision }));

function batchWith(
  revision: number,
  codeChanges: TextChange[] | null,
  connectionId: string | null = "omar-1",
): LiveBatchMessage {
  return {
    ...batchAt(revision, `batch-${revision}`),
    code_changes: codeChanges,
    connection_id: connectionId,
  };
}

const above = { from: 0, to: 0, insert: "12345" };
const rangesAt = (places: OtherCodePlaces, revision: number) =>
  places.newPlacesAt(revision).map(({ range }) => range);

test("RT-02.4 a place moves with every batch after the text it is in", () => {
  const places = new OtherCodePlaces();
  places.take(saraAt(10, 14, 4));
  expect(rangesAt(places, 4)).toEqual([{ from: 10, to: 14 }]);
  places.takeBatch(batchWith(5, [above]));
  places.takeBatch(batchWith(6, [{ from: 16, to: 16, insert: "x" }]));
  expect(rangesAt(places, 6)).toEqual([{ from: 15, to: 20 }]);
});

test("RT-02.4 a place of somebody who is behind is moved to the text of now", () => {
  const places = new OtherCodePlaces();
  places.takeBatch(batchWith(5, [above]));
  places.takeBatch(batchWith(6, [above]));
  places.take(saraAt(10, 10, 5));
  expect(rangesAt(places, 6)).toEqual([{ from: 15, to: 15 }]);
});

test("RT-02.4 a place in a text that is not here yet waits for it", () => {
  const places = new OtherCodePlaces();
  places.takeBatch(batchWith(5, [above]));
  places.take(saraAt(30, 30, 6));
  expect(rangesAt(places, 5)).toEqual([]);
  places.takeBatch(batchWith(6, [above]));
  expect(rangesAt(places, 6)).toEqual([{ from: 30, to: 30 }]);
});

test("RT-02.4 whoever typed has the cursor behind the text, and anybody else in front", () => {
  const typed = [{ from: 10, to: 10, insert: "abc" }];
  for (const [connectionId, place] of [
    ["sara-1", 13],
    ["omar-1", 10],
  ] as const) {
    const places = new OtherCodePlaces();
    places.take(saraAt(10, 10, 4));
    places.takeBatch(batchWith(5, typed, connectionId));
    expect(rangesAt(places, 5)).toEqual([{ from: place, to: place }]);
  }
});

test("RT-02.4 a place is lost with a change that does not say how the text followed", () => {
  const replaced: LiveBatchMessage = {
    ...batchWith(5, [above]),
    operations: [{ op: "document.replace", json: "{}" }],
    schema_change: undefined,
  };
  for (const batch of [batchWith(5, null), replaced]) {
    const places = new OtherCodePlaces();
    places.take(saraAt(10, 10, 4));
    places.takeBatch(batch);
    expect(rangesAt(places, 5)).toEqual([]);
    places.take(saraAt(3, 3, 5));
    expect(rangesAt(places, 5)).toEqual([{ from: 3, to: 3 }]);
  }
});

test("RT-02.8 who is gone, or closed the code, has no place", () => {
  const places = new OtherCodePlaces();
  places.take(saraAt(10, 10, 4));
  expect(places.take([])).toEqual(["sara-1"]);
  expect(rangesAt(places, 4)).toEqual([]);
});
