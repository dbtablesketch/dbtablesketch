// The server's half of drawing together for the tests: what it has of one connection, by the rules of
// `shared_drawings.rs`, and what it refuses.
import type { LiveDrawingMessage, LiveDrawingRefusedMessage } from "@dbtablesketch/core-protocol";

import type { DrawingStroke } from "./presentation-drawing.svelte.ts";

type RefusalCode = LiveDrawingRefusedMessage["code"];

export class DrawingServerCopy {
  /** Null while the toggle is off. */
  strokes: DrawingStroke[] | null = null;
  laser: unknown = null;
  readonly #mostStrokes: number;
  readonly #mostStrokePoints: number;
  readonly #endedIds = new Set<string>();

  constructor({ mostStrokes = 500, mostStrokePoints = 5000 } = {}) {
    this.#mostStrokes = mostStrokes;
    this.#mostStrokePoints = mostStrokePoints;
  }

  /** Takes a message, and answers with what it refuses. */
  take(steps: LiveDrawingMessage["steps"]): LiveDrawingRefusedMessage | null {
    let code: RefusalCode | null = null;
    const refusedIds = new Set<string>();
    for (const step of steps) {
      const refusal = this.#takeStep(step);
      if (refusal !== null) {
        code ??= refusal.code;
        refusedIds.add(refusal.id);
      }
    }
    return code && { type: "drawing_refused", code, stroke_ids: [...refusedIds] };
  }

  #takeStep(step: LiveDrawingMessage["steps"][number]): { code: RefusalCode; id: string } | null {
    if (step.kind === "sharing") {
      this.strokes = step.is_on ? [] : null;
      this.laser = null;
      this.#endedIds.clear();
      return null;
    }
    const { strokes } = this;
    if (strokes === null) {
      return null;
    }
    switch (step.kind) {
      case "put_stroke": {
        const { id, points } = step.stroke;
        const oldPlace = strokes.findIndex((stroke) => stroke.id === id);
        if (points.length > this.#mostStrokePoints) {
          return { code: "stroke_too_long", id };
        }
        if (oldPlace < 0 && strokes.length >= this.#mostStrokes) {
          return { code: "too_many_strokes", id };
        }
        if (oldPlace >= 0) {
          strokes.splice(oldPlace, 1);
        }
        const place = strokes.findIndex((stroke) => stroke.id === step.before);
        const stroke = JSON.parse(JSON.stringify(step.stroke)) as DrawingStroke;
        strokes.splice(place < 0 ? strokes.length : place, 0, stroke);
        this.#endedIds.delete(id);
        return null;
      }
      case "add_points": {
        const stroke = strokes.find(({ id }) => id === step.id);
        if (stroke === undefined || this.#endedIds.has(step.id)) {
          return null;
        }
        if (stroke.points.length + step.points.length > this.#mostStrokePoints) {
          this.#endedIds.add(step.id);
          return { code: "stroke_too_long", id: step.id };
        }
        stroke.points.push(...step.points.map((point) => ({ ...point })));
        return null;
      }
      case "move_stroke":
        for (const point of strokes.find(({ id }) => id === step.id)?.points ?? []) {
          point.x += step.x;
          point.y += step.y;
        }
        return null;
      case "remove_strokes":
        this.strokes = strokes.filter(({ id }) => !step.ids.includes(id));
        return null;
      case "laser":
        this.laser = step.laser;
        return null;
    }
  }
}

/** The greatest distance between the same points of two lists, which have to be alike otherwise. */
export function greatestOffset(
  shared: readonly DrawingStroke[],
  drawn: readonly DrawingStroke[],
): number {
  const withoutPlaces = (strokes: readonly DrawingStroke[]) =>
    JSON.stringify(
      strokes.map(({ id, tool, color, width, points, text }) => [
        id,
        tool,
        color,
        width,
        points.length,
        text ?? null,
      ]),
    );
  if (withoutPlaces(shared) !== withoutPlaces(drawn)) {
    return Infinity;
  }
  return Math.max(
    0,
    ...shared.flatMap((stroke, place) =>
      stroke.points.map((point, index) => {
        const drawnPoint = drawn[place]!.points[index]!;
        return Math.max(Math.abs(point.x - drawnPoint.x), Math.abs(point.y - drawnPoint.y));
      }),
    ),
  );
}
