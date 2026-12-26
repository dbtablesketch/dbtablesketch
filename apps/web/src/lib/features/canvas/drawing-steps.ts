// How many tables the canvas adds in one frame when a jump brings a new part of the diagram into
// view (CM-03.6): a full table costs the page more than a frame's time on a slow computer, so they
// come a few at a time, as many as the last frame had room for.
import type { Rect } from "@dbtablesketch/core-protocol";

/** Tables in the first step, and always added at once when there are no more. */
export const firstStepSize = 2;
/** Never more in a step, however short its work. */
const largestStepSize = 24;
/** Lines in a step for each table it could have: a line costs the page much less. */
export const linesPerTable = 4;
/** A frame longer than this missed more than one, so it had far too many. */
const longFrameMilliseconds = 34;
/** A step whose own work is shorter than this has room for more. */
const shortWorkMilliseconds = 7;
/** With more work than this, a full cleaning up (33 ms on a slow computer) no longer fits. */
const longWorkMilliseconds = 13;

/**
 * The size of the next step, from the last one's, how long its frame took and how long its own work.
 * The work decides when it grows, not the frame: on a slow computer every frame is long, and steps
 * of one table each made Svelte Flow go through the whole drawing hundreds of times.
 */
export function nextStepSize(
  lastStepSize: number,
  frameMilliseconds: number,
  workMilliseconds: number,
): number {
  if (frameMilliseconds > longFrameMilliseconds || workMilliseconds > longWorkMilliseconds) {
    return Math.max(1, Math.floor(lastStepSize / 2));
  }
  return workMilliseconds < shortWorkMilliseconds
    ? Math.min(largestStepSize, lastStepSize + 1)
    : lastStepSize;
}

/** Whether two rectangles have a point in common. */
export function areTouching(first: Rect, second: Rect): boolean {
  return (
    first.x <= second.x + second.w &&
    first.x + first.w >= second.x &&
    first.y <= second.y + second.h &&
    first.y + first.h >= second.y
  );
}

/** The smallest rectangle around both: what a glide from one view to the other passes. */
export function rectangleAround(first: Rect, second: Rect): Rect {
  const x = Math.min(first.x, second.x);
  const y = Math.min(first.y, second.y);
  return {
    x,
    y,
    w: Math.max(first.x + first.w, second.x + second.w) - x,
    h: Math.max(first.y + first.h, second.y + second.h) - y,
  };
}

type PlacedNode = { position: { x: number; y: number }; width?: number; height?: number };

/**
 * The nodes in the order to draw them: the ones that touch the area, nearest to the middle of the
 * view first, then the others. Those are not free either: a line across the view puts the tables at
 * both its ends on the page, wherever they are.
 */
export function drawingOrder<Element extends PlacedNode>(
  nodes: readonly Element[],
  area: Rect,
  view: Rect,
): { ordered: Element[]; countInArea: number } {
  const middleX = view.x + view.w / 2;
  const middleY = view.y + view.h / 2;
  const inArea: { node: Element; distance: number }[] = [];
  const elsewhere: Element[] = [];
  for (const node of nodes) {
    const { x, y } = node.position;
    const width = node.width ?? 0;
    const height = node.height ?? 0;
    if (areTouching({ x, y, w: width, h: height }, area)) {
      const distance = Math.hypot(x + width / 2 - middleX, y + height / 2 - middleY);
      inArea.push({ node, distance });
    } else {
      elsewhere.push(node);
    }
  }
  inArea.sort((first, second) => first.distance - second.distance);
  return {
    ordered: [...inArea.map(({ node }) => node), ...elsewhere],
    countInArea: inArea.length,
  };
}

/** Takes what a step shows out of what still waits, in place: a new set for each step is thrown away. */
export function stopWaiting<Element>(waiting: Set<Element>, shown: readonly Element[]): void {
  for (const element of shown) {
    waiting.delete(element);
  }
}

type PlacedLine = { source: string; target: string; data?: { visibleSpan?: unknown } };

/**
 * The lines that may cross the area: those whose two tables' common box touches it, as Svelte Flow
 * decides it, and every line that runs outside that box.
 */
export function linesTouching<Line extends PlacedLine>(
  lines: readonly Line[],
  nodes: readonly (PlacedNode & { id: string })[],
  area: Rect,
): Line[] {
  const boxes = new Map(
    nodes.map(({ id, position: { x, y }, width = 0, height = 0 }) => [
      id,
      { x, y, w: width, h: height },
    ]),
  );
  return lines.filter(({ source, target, data }) => {
    const sourceBox = boxes.get(source);
    const targetBox = boxes.get(target);
    return (
      sourceBox !== undefined &&
      targetBox !== undefined &&
      (data?.visibleSpan !== undefined || areTouching(rectangleAround(sourceBox, targetBox), area))
    );
  });
}

/**
 * The lines to show beside the tables shown so far: those on the page already, and those of tables
 * this build adds, once both ends are there. Any other line waits for the line steps, also when its
 * tables are long there: a build that comes in the middle of those steps would otherwise draw all
 * that are left at once.
 */
export function linesShownWithTables<Line extends PlacedLine & { id: string }>(
  lines: readonly Line[],
  shownLineIds: ReadonlySet<string>,
  addedTableIds: ReadonlySet<string>,
  waitingTableIds: ReadonlySet<string>,
): Line[] {
  return lines.filter(
    ({ id, source, target }) =>
      !waitingTableIds.has(source) &&
      !waitingTableIds.has(target) &&
      (shownLineIds.has(id) || addedTableIds.has(source) || addedTableIds.has(target)),
  );
}
