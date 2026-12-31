// Which objects have a discussion badge on the canvas, and where they are (DS-03.1, DS-03.3).
import type { IndexEntry } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import type { ObjectNumbers } from "#lib/features/discussions/editor-discussions.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";

import {
  areColumnNamesDrawn,
  connectableObjects,
  discussedBoxesOf,
  objectBoxes,
} from "./discussed-boxes.ts";
import type { CanvasNode } from "./flow-elements.ts";

const entry = (id: string, changes: Partial<IndexEntry> = {}): IndexEntry => ({
  id,
  kind: "table",
  name: id,
  schema_name: null,
  x: 0,
  y: 0,
  w: 240,
  h: 200,
  group_id: null,
  color: null,
  collapsed: false,
  locked: false,
  column_count: 5,
  keys_h: 90,
  ...changes,
});

function indexOf(...entries: IndexEntry[]): DiagramIndex {
  const index = new DiagramIndex();
  index.entries = new Map(entries.map((indexEntry) => [indexEntry.id, indexEntry]));
  return index;
}

const looks = { hasToolsAbove: () => false, isDimmed: () => false };
const numbersOf = (kind: "table" | "group" | "note", id: string): ObjectNumbers => ({
  anchor: { kind, id },
  openCount: 1,
  unreadCount: 0,
});

test("DS-03.3 there are badges only where tables have the names of their columns", () => {
  expect(areColumnNamesDrawn("full", "all")).toBe(true);
  expect(areColumnNamesDrawn("keys", "all")).toBe(true);
  expect(areColumnNamesDrawn("full", "keys")).toBe(true);
  expect(areColumnNamesDrawn("compact", "all")).toBe(false);
  expect(areColumnNamesDrawn("full", "names")).toBe(false);
});

test("DS-03.1 a deleted object, a collapsed table and a group without tables have no badge", () => {
  const index = indexOf(
    entry("users", { group_id: "people" }),
    entry("folded", { collapsed: true }),
    entry("people", { kind: "group", name: "People" }),
    entry("empty", { kind: "group" }),
    entry("remark", { kind: "note", h: 120 }),
  );
  const boxes = objectBoxes(index, [], "full", "all");
  const discussed = discussedBoxesOf(
    [
      numbersOf("table", "users"),
      numbersOf("table", "gone"),
      numbersOf("table", "folded"),
      numbersOf("group", "people"),
      numbersOf("group", "empty"),
      numbersOf("note", "remark"),
    ],
    new Map(),
    index,
    boxes,
    looks,
  );
  expect(discussed.map(({ objectId }) => objectId)).toEqual(["users", "people", "remark"]);
});

test("AI-04.2 a table with findings has a badge, with or without discussions", () => {
  const index = indexOf(entry("users"), entry("orders"), entry("folded", { collapsed: true }));
  const boxes = objectBoxes(index, [], "full", "all");
  const findingCounts = new Map([
    ["orders", 2],
    ["users", 1],
    ["folded", 4],
    ["gone", 3],
  ]);
  const discussed = discussedBoxesOf(
    [numbersOf("table", "users")],
    findingCounts,
    index,
    boxes,
    looks,
  );
  expect(
    discussed.map(({ objectId, openCount, findingCount }) => [objectId, openCount, findingCount]),
  ).toEqual([
    ["users", 1, 1],
    ["orders", 0, 2],
  ]);
});

test("DS-03.3 a box is as the canvas draws it, also with key columns only and during a drag", () => {
  const index = indexOf(entry("users"), entry("remark", { kind: "note", h: 120, keys_h: 0 }));
  expect(objectBoxes(index, [], "keys", "all").get("users")?.height).toBe(90);
  expect(objectBoxes(index, [], "keys", "all").get("remark")?.height).toBe(120);
  const dragged = {
    id: "remark",
    type: "sticky-note",
    position: { x: 70, y: 80 },
    width: 240,
    height: 120,
    data: {},
  } as unknown as CanvasNode;
  expect(objectBoxes(index, [dragged], "full", "all").get("remark")).toEqual({
    x: 70,
    y: 80,
    width: 240,
    height: 120,
  });
});

test("DS-11.2 pins go on tables and groups as they are drawn, the selected ones on top", () => {
  const index = indexOf(
    entry("users", { group_id: "people" }),
    entry("orders", { x: 100 }),
    entry("people", { kind: "group", name: "People" }),
    entry("remark", { kind: "note", h: 120 }),
  );
  const boxes = objectBoxes(index, [], "compact", "all");
  const objects = connectableObjects(index, boxes, (objectId) => objectId === "users");
  expect(objects.map(({ kind, id }) => [kind, id])).toEqual([
    ["table", "orders"],
    ["group", "people"],
    ["table", "users"],
  ]);
  // Zoomed far out a table is its header.
  expect(objects.at(-1)?.box.height).toBe(34);
});
