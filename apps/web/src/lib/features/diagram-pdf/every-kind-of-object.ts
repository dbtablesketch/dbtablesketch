// Render data for the tests with every kind of object in every way the image export draws it, so
// each element and attribute the renderer writes is in its drawing.
import type {
  ColumnRender,
  RelationshipRender,
  RenderData,
  TableRender,
} from "@dbtablesketch/core-protocol";

import { tableColorHex } from "../canvas/table-colors.ts";

function column(name: string, changes: Partial<ColumnRender> = {}): ColumnRender {
  return {
    id: name,
    name,
    type: "varchar(255)",
    primary_key: false,
    foreign_key: false,
    unique: false,
    indexed: false,
    nullable: false,
    has_comment: false,
    comment: "",
    enum_values: null,
    auto_increment: false,
    default: null,
    checks: [],
    ...changes,
  };
}

function table(
  name: string,
  x: number,
  y: number,
  columns: ColumnRender[],
  changes: Partial<TableRender> = {},
): TableRender {
  return {
    kind: "table",
    id: name,
    name,
    schema_name: null,
    color: null,
    x,
    y,
    w: 280,
    h: 34 + columns.length * 28,
    collapsed: false,
    locked: false,
    column_count: columns.length,
    relationship_count: 1,
    has_comment: false,
    comment: "",
    group_id: null,
    columns,
    indexes: [],
    ...changes,
  };
}

function relationship(
  id: string,
  from: [string, string],
  to: [string, string],
  changes: Partial<RelationshipRender> = {},
): RelationshipRender {
  return {
    kind: "relationship",
    id,
    name: null,
    relationship_kind: "many_to_one",
    from: { table_id: from[0], column_id: from[1] },
    to: { table_id: to[0], column_id: to[1] },
    from_optional: false,
    to_optional: false,
    color: null,
    bend: null,
    route: null,
    flow_reversed: false,
    ...changes,
  };
}

export const everyKindOfObject: RenderData[] = [
  {
    kind: "group",
    id: "accounts",
    name: "Accounts & <people>",
    color: tableColorHex("teal"),
    x: -40,
    y: -60,
    w: 380,
    h: 400,
    collapsed: false,
  },
  table(
    "users",
    0,
    0,
    [
      column("id", { type: "bigint", primary_key: true, auto_increment: true }),
      column("email", { unique: true, has_comment: true, comment: "Not drawn: 注" }),
      column("status", {
        type: "enum('waiting','active','suspended','deleted')",
        enum_values: ["waiting", "active", "suspended", "deleted"],
        nullable: true,
      }),
      column("город", { indexed: true, default: { kind: "string", value: "x" } }),
      column("age", { type: "int", nullable: true, checks: ["age > 0"] }),
    ],
    { group_id: "accounts", color: tableColorHex("blue"), has_comment: true },
  ),
  table(
    "orders",
    520,
    40,
    [
      column("id", { type: "bigint", primary_key: true }),
      column("user_id", { type: "bigint", foreign_key: true, nullable: true }),
      column("a_column_with_a_name_that_is_far_too_long_for_its_table"),
    ],
    { schema_name: "shop", color: "#123456", locked: true },
  ),
  table("archive", 520, 320, [column("id"), column("user_id")], {
    collapsed: true,
    relationship_count: 1,
  }),
  table("empty", 900, 40, []),
  relationship("orders-users", ["orders", "user_id"], ["users", "id"], { from_optional: true }),
  relationship("users-archive", ["users", "email"], ["archive", "id"], {
    name: "archived_users",
    relationship_kind: "many_to_many",
    color: tableColorHex("rose"),
    to_optional: true,
    bend: { dx: 20, dy: 30 },
  }),
  relationship("archive-orders", ["archive", "user_id"], ["orders", "id"], {
    relationship_kind: "one_to_one",
  }),
  {
    kind: "note",
    id: "reminder",
    content: "Ask before you change this.\nπ is about 3.14",
    color: "pink",
    font_size: "m",
    x: 900,
    y: 160,
    w: 220,
    h: 140,
  },
  {
    kind: "note",
    id: "unwritten",
    content: "",
    color: "yellow",
    font_size: "s",
    x: 900,
    y: 340,
    w: 220,
    h: 140,
  },
];
