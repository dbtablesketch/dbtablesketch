// Where what others have selected is outlined on the canvas (RT-02.3).
import type { IndexEntry, RenderData, TableRender } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import type { PresentPerson } from "#lib/features/presence/present-people-list.ts";

import { buildFlowElements, plainLinePath, type BuildOptions } from "./flow-elements.ts";
import { placeOtherSelections, type DrawnObjects } from "./other-selection-places.ts";

const personOf = (userId: string): PresentPerson => ({
  userId,
  name: userId,
  initials: "P",
  access: "edit",
  isGuest: false,
  colorNumber: 1,
});
const sara = personOf("sara");
const omar = personOf("omar");

const columnOf = (id: string): TableRender["columns"][number] => ({
  id,
  name: id,
  type: "bigint",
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
});

const tableOf = (id: string, x: number): RenderData => ({
  kind: "table",
  id,
  name: id,
  schema_name: null,
  color: null,
  x,
  y: 100,
  w: 240,
  h: 86,
  collapsed: false,
  locked: false,
  column_count: 2,
  relationship_count: 1,
  has_comment: false,
  comment: "",
  group_id: null,
  columns: [columnOf(`${id}.id`), columnOf(`${id}.name`)],
  indexes: [],
});

const line: RenderData = {
  kind: "relationship",
  id: "line",
  name: null,
  relationship_kind: "many_to_one",
  from: { table_id: "orders", column_id: "orders.name" },
  to: { table_id: "users", column_id: "users.id" },
  from_optional: false,
  to_optional: false,
  color: null,
  bend: null,
  route: null,
  flow_reversed: false,
};

function drawnAt(
  detail: BuildOptions["detail"],
  changes: Partial<DrawnObjects> = {},
): DrawnObjects {
  const { nodes, edges, plainLines } = buildFlowElements(
    [tableOf("users", 0), tableOf("orders", 400), line],
    {
      detail,
      selectedIds: new Set(),
      localBoxes: new Map(),
      previousNodes: new Map(),
      previousEdges: new Map(),
    },
  );
  return {
    nodes,
    edges,
    plainLines,
    areCommentsShown: false,
    rectangleTables: [],
    liveBend: null,
    liveRoute: null,
    ...changes,
  };
}

const selectedBy = (person: PresentPerson, ...objectIds: string[]) =>
  objectIds.map((objectId) => ({ objectId, people: [person] }));

describe("tables and columns", () => {
  test("RT-02.3 a table has its box, and an object that is not drawn or deleted is left out", () => {
    expect(placeOtherSelections(selectedBy(sara, "users", "gone"), drawnAt("full"))).toEqual([
      {
        objectId: "users",
        people: [sara],
        place: { kind: "box", x: 0, y: 100, width: 240, height: 86 },
      },
    ]);
  });

  test("RT-02.3 a column has its row, and its table no outline of the same person", () => {
    const selections = [
      { objectId: "users.name", people: [sara] },
      { objectId: "users", people: [sara, omar] },
    ];
    const placed = placeOtherSelections(selections, drawnAt("full"));
    expect(placed).toEqual([
      {
        objectId: "users.name",
        people: [sara],
        place: { kind: "row", x: 0, y: 100 + 34 + 26, width: 240, height: 26 },
      },
      expect.objectContaining({ objectId: "users", people: [omar] }),
    ]);
  });

  test("RT-02.3 where tables show names alone, a column's outline is the table's", () => {
    const placed = placeOtherSelections(
      selectedBy(sara, "users.name", "users"),
      drawnAt("compact"),
    );
    expect(placed).toEqual([
      {
        objectId: "users",
        people: [sara],
        place: { kind: "box", x: 0, y: 100, width: 240, height: 34 },
      },
    ]);
  });

  test("RT-02.3 a table that is a rectangle has the rectangle's box", () => {
    const users = { id: "users", x: 7, y: 8, w: 240, h: 86 } as IndexEntry;
    const drawn = drawnAt("compact", { nodes: [], edges: [], rectangleTables: [users] });
    expect(placeOtherSelections(selectedBy(sara, "users"), drawn)[0]?.place).toEqual({
      kind: "box",
      x: 7,
      y: 8,
      width: 240,
      height: 34,
    });
  });
});

describe("relationships", () => {
  test("RT-02.3 a line's outline goes along the line, also when it is a plain one", () => {
    const drawn = drawnAt("full");
    const [placed] = placeOtherSelections(selectedBy(sara, "line"), drawn);
    // From the row of `orders.name` to the one of `users.id`.
    expect(placed?.place).toMatchObject({ kind: "line", path: expect.stringMatching(/^M400 173/) });
    const [from, to] = [400, 0].map((left, end) => ({
      box: { left, right: left + 240, top: 100, bottom: 186 },
      rowY: end === 0 ? 173 : 147,
    }));
    const plainLine = {
      id: "line",
      relationship: line as Extract<RenderData, { kind: "relationship" }>,
      from: from!,
      to: to!,
      obstacles: [],
      bounds: { left: 0, right: 640, top: 100, bottom: 186 },
    };
    const [asPlain] = placeOtherSelections(selectedBy(sara, "line"), {
      ...drawn,
      edges: [],
      plainLines: [plainLine],
    });
    expect(asPlain?.place).toMatchObject({ path: plainLinePath(plainLine) });
    expect(asPlain?.place).toEqual(placed?.place);
  });

  test("RT-02.3 it follows a table that is dragged", () => {
    const drawn = drawnAt("full");
    const moved = drawn.nodes.map((node) =>
      node.id === "orders" ? { ...node, position: { x: 500, y: 100 } } : node,
    );
    const [placed] = placeOtherSelections(selectedBy(sara, "line"), { ...drawn, nodes: moved });
    expect(placed?.place).toMatchObject({ path: expect.stringMatching(/^M500 173/) });
  });
});
