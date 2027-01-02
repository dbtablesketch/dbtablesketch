// Where the canvas has room for discussion badges (DS-03.3): the box of every table, group and note, near
// the view as it is drawn now and elsewhere from the light index, and what a badge may not cover.
import type { Detail, Id } from "@dbtablesketch/core-protocol";

import { tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";
import type { ConnectableObject } from "#lib/features/canvas-threads/pin-places.ts";
import {
  groupNameBox,
  type BadgeBox,
  type BadgeObstacle,
  type DiscussedBox,
} from "#lib/features/discussions/badge-places.ts";
import type { ObjectNumbers } from "#lib/features/discussions/editor-discussions.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { ColumnDisplay } from "#lib/state/layout-state.svelte.ts";

import type { CanvasNode } from "./flow-elements.ts";
import { boxOfNode } from "./other-selection-places.ts";

export type ObjectBoxes = ReadonlyMap<Id, BadgeBox>;

/** Whether tables have the names of their columns, without which nothing has a badge (D5, D9). */
export const areColumnNamesDrawn = (detail: Detail, columnDisplay: ColumnDisplay): boolean =>
  detail !== "compact" && columnDisplay !== "names";

/** The boxes of all objects; a group without tables is not drawn and has none. */
export function objectBoxes(
  index: Pick<DiagramIndex, "entries" | "tablesOf" | "groupRegionOf">,
  nodes: readonly CanvasNode[],
  detail: Detail,
  columnDisplay: ColumnDisplay,
): ObjectBoxes {
  const isNameOnly = detail === "compact" || columnDisplay === "names";
  const isKeysOnly = detail === "keys" || columnDisplay === "keys";
  const boxes = new Map<Id, BadgeBox>();
  for (const entry of index.entries.values()) {
    if (entry.kind === "group") {
      const region = index.tablesOf(entry.id).length > 0 ? index.groupRegionOf(entry.id) : null;
      if (region !== null) {
        boxes.set(entry.id, { x: region.x, y: region.y, width: region.w, height: region.h });
      }
      continue;
    }
    const { x, y, w: width } = entry;
    const tableHeight =
      entry.collapsed || isNameOnly ? tableHeaderHeight : isKeysOnly ? entry.keys_h : entry.h;
    boxes.set(entry.id, { x, y, width, height: entry.kind === "table" ? tableHeight : entry.h });
  }
  for (const node of nodes) {
    if (boxes.has(node.id)) {
      const { x, y, width, height } = boxOfNode(node);
      boxes.set(node.id, { x, y, width, height });
    }
  }
  return boxes;
}

/** The tables and groups that a pin can be on, those drawn on top last (DS-11.2). */
export function connectableObjects(
  index: Pick<DiagramIndex, "entries">,
  boxes: ObjectBoxes,
  isSelected: (objectId: Id) => boolean,
): ConnectableObject[] {
  const objects = [...boxes].flatMap(([id, box]): ConnectableObject[] => {
    const kind = index.entries.get(id)?.kind;
    return kind === "table" || kind === "group" ? [{ kind, id, box }] : [];
  });
  // What is selected is drawn over the others.
  return [
    ...objects.filter(({ id }) => !isSelected(id)),
    ...objects.filter(({ id }) => isSelected(id)),
  ];
}

/** Every table and note, and the name of every group. */
export function objectObstacles(
  index: Pick<DiagramIndex, "entries">,
  boxes: ObjectBoxes,
): BadgeObstacle[] {
  const obstacles: BadgeObstacle[] = [];
  for (const [objectId, box] of boxes) {
    const entry = index.entries.get(objectId);
    const covered = entry?.kind === "group" ? groupNameBox(box, entry.name) : box;
    obstacles.push({ objectId, ...covered });
  }
  return obstacles;
}

/**
 * The objects that have a badge, those with discussions first; one that the diagram does not have any more
 * has none. `findingCounts` has the assistant's findings by the id of their table (AI-04.2).
 */
export function discussedBoxesOf(
  discussedObjects: readonly ObjectNumbers[],
  findingCounts: ReadonlyMap<Id, number>,
  index: Pick<DiagramIndex, "entries">,
  boxes: ObjectBoxes,
  looks: {
    hasToolsAbove: (kind: DiscussedBox["kind"], objectId: Id) => boolean;
    isDimmed: (tableId: Id) => boolean;
  },
): DiscussedBox[] {
  const discussedIds = new Set(discussedObjects.map(({ anchor }) => anchor.id));
  const onlyFindings = [...findingCounts.keys()]
    .filter((tableId) => !discussedIds.has(tableId))
    .map((id): ObjectNumbers => ({
      anchor: { kind: "table", id },
      openCount: 0,
      unreadCount: 0,
    }));
  return [...discussedObjects, ...onlyFindings].flatMap((numbers) => {
    const { kind, id: objectId } = numbers.anchor;
    const { openCount, unreadCount } = numbers;
    const entry = index.entries.get(objectId);
    const box = boxes.get(objectId);
    if (entry?.kind !== kind || box === undefined || (kind === "table" && entry.collapsed)) {
      return [];
    }
    return [
      {
        ...box,
        objectId,
        kind,
        name: entry.name,
        openCount,
        unreadCount,
        findingCount: findingCounts.get(objectId) ?? 0,
        isTopTaken: looks.hasToolsAbove(kind, objectId),
        isDimmed: kind === "table" && looks.isDimmed(objectId),
      },
    ];
  });
}
