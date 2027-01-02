// Where on the canvas the objects are that others have selected (RT-02.3), read from what the canvas
// draws: the nodes, which also follow a drag, and the lines. The core sends only what is near the view,
// so nothing far away has a place. A column that is not drawn is outlined as its table: a column always
// comes with its table (`selectionToSend`), and only while its row is drawn the table is left out.
import type { Id, IndexEntry } from "@dbtablesketch/core-protocol";

import { tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";
import type { ManualRoute } from "#lib/features/canvas-ui/manual-route.ts";
import type { OtherSelection, PresentPerson } from "#lib/features/presence/present-people-list.ts";
import type { PlacedSelection, SelectedPlace } from "#lib/features/presence/selected-place.ts";

import { columnRowHeight, columnRowMiddles } from "./canvas-geometry.ts";
import {
  drawnTableHeight,
  drawsComments,
  type CanvasNode,
  type PlainLine,
  type RelationshipEdge,
  type TableNode,
} from "./flow-elements.ts";
import {
  manualRelationshipRoute,
  manualRouteOf,
  relationshipRoute,
  type BendOffset,
  type RouteEnd,
} from "./relationship-route.ts";

/** What the canvas draws now. */
export type DrawnObjects = {
  nodes: readonly CanvasNode[];
  edges: readonly RelationshipEdge[];
  plainLines: readonly PlainLine[];
  areCommentsShown: boolean;
  /** The tables from the light index near the view, while they are rectangles (PF-01.6). */
  rectangleTables: readonly IndexEntry[];
  /** A line while it is dragged: its bend, or its shape. */
  liveBend: { relationshipId: Id; bend: BendOffset } | null;
  liveRoute: { relationshipId: Id; route: ManualRoute } | null;
};

function isTableNode(node: CanvasNode): node is TableNode {
  return node.type !== "group-region" && node.type !== "sticky-note";
}

/** Where a node is drawn, also while it is dragged. */
export function boxOfNode(node: CanvasNode): SelectedPlace & { kind: "box" } {
  const { x, y } = node.position;
  // A table's node has its border on top of the height of its rows.
  const height = isTableNode(node)
    ? drawnTableHeight(node.data.table, node.type!)
    : (node.height ?? 0);
  return { kind: "box", x, y, width: node.width ?? 0, height };
}

type PlacedRow = { tableId: Id; place: SelectedPlace };

/** The rows of the selected columns in a table; none where it shows its name alone. */
function rowsOf(node: TableNode, selectedIds: ReadonlySet<Id>, areCommentsShown: boolean) {
  const { table } = node.data;
  const rows: [Id, PlacedRow][] = [];
  if (node.type !== "table" && node.type !== "table-keys") {
    return rows;
  }
  if (!table.columns.some(({ id }) => selectedIds.has(id))) {
    return rows;
  }
  const middles = columnRowMiddles(table, drawsComments(node.type, areCommentsShown));
  table.columns.forEach(({ id }, position) => {
    if (selectedIds.has(id)) {
      const place: SelectedPlace = {
        kind: "row",
        x: node.position.x,
        y: node.position.y + middles[position]! - columnRowHeight / 2,
        width: node.width ?? table.w,
        height: columnRowHeight,
      };
      rows.push([id, { tableId: table.id, place }]);
    }
  });
  return rows;
}

function linePlace(
  { relationship, from, to, obstacles }: Omit<PlainLine, "id" | "bounds">,
  { liveBend, liveRoute }: Pick<DrawnObjects, "liveBend" | "liveRoute">,
): SelectedPlace {
  const isSelfReference = relationship.from.table_id === relationship.to.table_id;
  const storedRoute = relationship.route ? manualRouteOf(relationship.route) : null;
  const shape = liveRoute?.relationshipId === relationship.id ? liveRoute.route : storedRoute;
  const bend = liveBend?.relationshipId === relationship.id ? liveBend.bend : relationship.bend;
  const { path, middle } = shape
    ? manualRelationshipRoute(from, to, isSelfReference, shape)
    : relationshipRoute(from, to, isSelfReference, bend ?? null, obstacles);
  return { kind: "line", path, middle };
}

/** An end of an edge's line, on its table's node as it is now. */
function edgeEnd(
  node: CanvasNode | undefined,
  width: number,
  height: number,
  rowMiddle: number,
): RouteEnd | null {
  if (node === undefined) {
    return null;
  }
  const { x: left, y: top } = node.position;
  const box = { left, right: left + (node.width ?? width), top, bottom: top + height };
  return { box, rowY: top + rowMiddle };
}

function edgePlace(
  { source, target, data }: RelationshipEdge,
  nodeById: ReadonlyMap<string, CanvasNode>,
  drawn: DrawnObjects,
): SelectedPlace | null {
  if (data === undefined) {
    return null;
  }
  const from = edgeEnd(nodeById.get(source), data.fromWidth, data.fromHeight, data.fromRowMiddle);
  const to = edgeEnd(nodeById.get(target), data.toWidth, data.toHeight, data.toRowMiddle);
  const { relationship, obstacles } = data;
  return from && to ? linePlace({ relationship, from, to, obstacles }, drawn) : null;
}

/** The selections with their places on the canvas, those that are not drawn left out. */
export function placeOtherSelections(
  selections: readonly OtherSelection[],
  drawn: DrawnObjects,
): PlacedSelection[] {
  if (selections.length === 0) {
    return [];
  }
  const selectedIds = new Set(selections.map(({ objectId }) => objectId));
  const places = new Map<Id, SelectedPlace>();
  const rows = new Map<Id, PlacedRow>();
  for (const { id, x, y, w } of drawn.rectangleTables) {
    if (selectedIds.has(id)) {
      places.set(id, { kind: "box", x, y, width: w, height: tableHeaderHeight });
    }
  }
  for (const node of drawn.nodes) {
    if (!selectedIds.has(node.id)) {
      continue;
    }
    places.set(node.id, boxOfNode(node));
    if (isTableNode(node)) {
      for (const [columnId, row] of rowsOf(node, selectedIds, drawn.areCommentsShown)) {
        rows.set(columnId, row);
        places.set(columnId, row.place);
      }
    }
  }
  const selectedEdges = drawn.edges.filter(({ id }) => selectedIds.has(id));
  if (selectedEdges.length > 0) {
    const nodeById = new Map(drawn.nodes.map((node) => [node.id, node]));
    for (const edge of selectedEdges) {
      const place = edgePlace(edge, nodeById, drawn);
      if (place !== null) {
        places.set(edge.id, place);
      }
    }
  }
  for (const plainLine of drawn.plainLines) {
    if (selectedIds.has(plainLine.id)) {
      places.set(plainLine.id, linePlace(plainLine, drawn));
    }
  }

  // Whoever has a column of the table selected has their outline round the row.
  const peopleInRows = new Map<Id, PresentPerson[]>();
  for (const { objectId, people } of selections) {
    const row = rows.get(objectId);
    if (row !== undefined) {
      peopleInRows.set(row.tableId, [...(peopleInRows.get(row.tableId) ?? []), ...people]);
    }
  }
  return selections.flatMap(({ objectId, people }) => {
    const place = places.get(objectId);
    const inRows = peopleInRows.get(objectId);
    const shownPeople = inRows ? people.filter((person) => !inRows.includes(person)) : people;
    return place === undefined || shownPeople.length === 0
      ? []
      : [{ objectId, people: shownPeople, place }];
  });
}
