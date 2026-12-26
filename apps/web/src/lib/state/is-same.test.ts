// What the canvas keeps of an answer of the core is decided by `isSame`: a field it missed would
// leave a changed table, line, note or group drawn as it was. The samples name every field.
import type {
  GroupRender,
  NoteRender,
  RelationshipRender,
  RenderData,
  TableRender,
} from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { isSame } from "./is-same.ts";

const table: Required<TableRender> = {
  kind: "table",
  id: "users",
  name: "users",
  schema_name: null,
  color: "blue",
  x: 0,
  y: 20,
  w: 240,
  h: 60,
  collapsed: false,
  locked: false,
  column_count: 1,
  relationship_count: 1,
  has_comment: true,
  comment: "People",
  group_id: null,
  stub: true,
  columns: [
    {
      id: "users-id",
      name: "id",
      type: "integer",
      primary_key: true,
      foreign_key: false,
      unique: false,
      indexed: false,
      nullable: false,
      has_comment: false,
      comment: "",
      enum_values: ["one", "two"],
      auto_increment: true,
      identity: { seed: 1, increment: 1 },
      default: { kind: "number", value: 1 },
      checks: ["id > 0"],
    },
  ],
  indexes: [{ id: "users-index", name: "users_index", kind: "unique" }],
};
const relationship: Required<RelationshipRender> = {
  kind: "relationship",
  id: "posts-users",
  name: null,
  relationship_kind: "many_to_one",
  from: { table_id: "posts", column_id: "posts-user" },
  to: { table_id: "users", column_id: "users-id" },
  from_optional: false,
  to_optional: true,
  color: null,
  bend: { dx: 10, dy: 20 },
  route: { from_side: "left", to_side: "right", vertical_xs: [10], horizontal_ys: [20] },
  flow_reversed: false,
};
const group: Required<GroupRender> = {
  kind: "group",
  id: "people",
  name: "People",
  color: null,
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  collapsed: false,
};
const note: Required<NoteRender> = {
  kind: "note",
  id: "note",
  content: "Remember",
  color: "yellow",
  font_size: "m",
  x: 0,
  y: 0,
  w: 100,
  h: 100,
};

/** Every value in the data, as the way to it. */
function pathsOf(data: unknown): (string | number)[][] {
  if (typeof data !== "object" || data === null) {
    return [[]];
  }
  return Object.entries(data).flatMap(([field, value]) =>
    pathsOf(value).map((path) => [field, ...path]),
  );
}

/** A copy with the value at the end of the way changed, or left out. */
function changedAt(data: RenderData, path: (string | number)[], isLeftOut: boolean): RenderData {
  const copy = structuredClone(data);
  let holder = copy as unknown as Record<string, unknown>;
  for (const field of path.slice(0, -1)) {
    holder = holder[field] as Record<string, unknown>;
  }
  const field = path.at(-1)!;
  if (isLeftOut) {
    Reflect.deleteProperty(holder, field);
  } else {
    holder[field] = "something else";
  }
  return copy;
}

describe("isSame", () => {
  test.each([table, relationship, group, note])(
    "sees a change in every field of a $kind",
    (data) => {
      expect(isSame(data, structuredClone(data))).toBe(true);
      for (const path of pathsOf(data)) {
        expect(isSame(data, changedAt(data, path, false)), path.join(".")).toBe(false);
        expect(isSame(data, changedAt(data, path, true)), path.join(".")).toBe(false);
        expect(isSame(changedAt(data, path, true), data), path.join(".")).toBe(false);
      }
    },
  );

  test("sees a longer list, another order and a list in place of an object", () => {
    expect(isSame(["one"], ["one", "two"])).toBe(false);
    expect(isSame(["one", "two"], ["two", "one"])).toBe(false);
    expect(isSame({}, [])).toBe(false);
    expect(isSame([], {})).toBe(false);
    expect(isSame(null, {})).toBe(false);
  });
});
