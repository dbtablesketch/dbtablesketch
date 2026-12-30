// What somebody draws while presenting, told in steps (RT-09.2): the ones that make one list of strokes
// into another, and what a list is after them. The server and the others' editors do the same with them
// (09-core-interface.md, Drawing together).
import type { LiveDrawingStep } from "@dbtablesketch/core-protocol";

import type { DrawingStroke, Point } from "./presentation-drawing.svelte.ts";

/** The most points of one step, so that every step fits in a message of 64 KiB. */
export const mostStepPoints = 1000;

/**
 * Places are told to a hundredth of a unit, which nobody sees. After a move each point can be off by the
 * roundings of where it was and where it is; that is not a change. It does not grow with more moves,
 * since what is compared is always the same first point.
 */
const roundingTolerance = 0.025;

export const roundPlace = (value: number): number => Math.round(value * 100) / 100;

/** How far the first `count` points went, all of them alike; null when they did not. */
function shiftBetween(
  sentPoints: readonly Point[],
  points: readonly Point[],
  count: number,
): Point | null {
  const [sentFirst] = sentPoints;
  const [first] = points;
  if (sentFirst === undefined || first === undefined || points.length < count) {
    return null;
  }
  const x = roundPlace(first.x - sentFirst.x);
  const y = roundPlace(first.y - sentFirst.y);
  for (let index = 0; index < count; index += 1) {
    const sentPoint = sentPoints[index]!;
    const point = points[index]!;
    if (
      Math.abs(point.x - sentPoint.x - x) > roundingTolerance ||
      Math.abs(point.y - sentPoint.y - y) > roundingTolerance
    ) {
      return null;
    }
  }
  return { x, y };
}

function addPointsSteps(id: string, points: readonly Point[]): LiveDrawingStep[] {
  const steps: LiveDrawingStep[] = [];
  for (let start = 0; start < points.length; start += mostStepPoints) {
    steps.push({ kind: "add_points", id, points: points.slice(start, start + mostStepPoints) });
  }
  return steps;
}

/** How a stroke that was sent becomes this one without being put again; null when it cannot. */
function changeSteps(sentStroke: DrawingStroke, stroke: DrawingStroke): LiveDrawingStep[] | null {
  if (sentStroke === stroke) {
    return [];
  }
  const isSameKind =
    sentStroke.tool === stroke.tool &&
    sentStroke.color === stroke.color &&
    sentStroke.width === stroke.width &&
    sentStroke.text === stroke.text;
  const sentCount = sentStroke.points.length;
  const shift = isSameKind ? shiftBetween(sentStroke.points, stroke.points, sentCount) : null;
  if (shift === null) {
    return null;
  }
  const hasMoved = shift.x !== 0 || shift.y !== 0;
  return [
    ...(hasMoved ? [{ kind: "move_stroke", id: stroke.id, ...shift } as const] : []),
    ...addPointsSteps(stroke.id, stroke.points.slice(sentCount)),
  ];
}

/**
 * The steps from what was sent to what there is now, both from the bottom to the top. What is gone goes
 * first, which makes room for what comes.
 */
export function drawingSteps(
  sent: readonly DrawingStroke[],
  now: readonly DrawingStroke[],
): LiveDrawingStep[] {
  const steps: LiveDrawingStep[] = [];
  const idsNow = new Set(now.map(({ id }) => id));
  const removedIds = sent.map(({ id }) => id).filter((id) => !idsNow.has(id));
  if (removedIds.length > 0) {
    steps.push({ kind: "remove_strokes", ids: removedIds });
  }

  // The strokes that stay where they are among the others; every other one is put.
  const sentPlaces = new Map(sent.map((stroke, place) => [stroke.id, { stroke, place }]));
  const stayingSteps = new Map<string, LiveDrawingStep[]>();
  let lastPlace = -1;
  for (const stroke of now) {
    const known = sentPlaces.get(stroke.id);
    if (known === undefined || known.place < lastPlace) {
      continue;
    }
    const changes = changeSteps(known.stroke, stroke);
    if (changes !== null) {
      stayingSteps.set(stroke.id, changes);
      lastPlace = known.place;
    }
  }

  // Those that are put under the same stroke go there one after the other, from the bottom up.
  const befores: (string | null)[] = [];
  let nextStaying: string | null = null;
  for (const stroke of [...now].reverse()) {
    befores.push(nextStaying);
    if (stayingSteps.has(stroke.id)) {
      nextStaying = stroke.id;
    }
  }
  befores.reverse();

  now.forEach((stroke, place) => {
    const changes = stayingSteps.get(stroke.id);
    if (changes !== undefined) {
      steps.push(...changes);
      return;
    }
    const firstPoints = stroke.points.slice(0, mostStepPoints);
    steps.push(
      { kind: "put_stroke", stroke: { ...stroke, points: firstPoints }, before: befores[place]! },
      ...addPointsSteps(stroke.id, stroke.points.slice(mostStepPoints)),
    );
  });
  return steps;
}

/** The strokes after these steps. A stroke that no step names stays the same object. */
export function applyDrawingSteps(
  strokes: readonly DrawingStroke[],
  steps: readonly LiveDrawingStep[],
): DrawingStroke[] {
  let result = [...strokes];
  const change = (id: string, changed: (stroke: DrawingStroke) => DrawingStroke) => {
    const place = result.findIndex((stroke) => stroke.id === id);
    const stroke = result[place];
    if (stroke !== undefined) {
      result[place] = changed(stroke);
    }
  };
  for (const step of steps) {
    switch (step.kind) {
      case "put_stroke": {
        const { stroke, before } = step;
        result = result.filter(({ id }) => id !== stroke.id);
        const place = before === null ? -1 : result.findIndex(({ id }) => id === before);
        result.splice(place < 0 ? result.length : place, 0, stroke);
        break;
      }
      case "add_points":
        change(step.id, (stroke) => ({ ...stroke, points: [...stroke.points, ...step.points] }));
        break;
      case "move_stroke":
        change(step.id, (stroke) => ({
          ...stroke,
          points: stroke.points.map(({ x, y }) => ({ x: x + step.x, y: y + step.y })),
        }));
        break;
      case "remove_strokes": {
        const removedIds = new Set(step.ids);
        result = result.filter(({ id }) => !removedIds.has(id));
        break;
      }
      case "laser":
        break;
    }
  }
  return result;
}
