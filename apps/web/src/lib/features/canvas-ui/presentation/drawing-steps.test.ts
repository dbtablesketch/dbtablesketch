// The steps that tell what somebody draws (RT-09.2), against the server's rules.
import { describe, expect, test } from "vitest";

import { DrawingServerCopy, greatestOffset } from "./drawing-server-copy.ts";
import { applyDrawingSteps, drawingSteps, mostStepPoints } from "./drawing-steps.ts";
import {
  type DrawingStroke,
  type Point,
  PresentationDrawing,
} from "./presentation-drawing.svelte.ts";

const penStroke = (id: string, points: Point[], changes: Partial<DrawingStroke> = {}) =>
  ({ id, tool: "pen", color: "red", width: 4, points, ...changes }) satisfies DrawingStroke;
const line = (count: number, x = 0): Point[] =>
  Array.from({ length: count }, (_nothing, index) => ({ x: x + index, y: index * 2 }));

/** Numbers that look random and are the same in every run. */
function randomNumbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** One thing that a person does with their drawings, somewhere. */
function drawSomething(drawing: PresentationDrawing, random: () => number): void {
  const place = () => ({ x: random() * 400 - 200, y: random() * 400 - 200 });
  const kind = Math.floor(random() * 12);
  if (kind < 3) {
    drawing.startStroke(random() < 0.5 ? "pen" : "box", place(), 1);
  } else if (kind < 6) {
    drawing.extendStroke(place());
    drawing.extendStroke(place());
  } else if (kind === 6) {
    drawing.finishStroke();
  } else if (kind === 7) {
    drawing.saveText({ point: place(), text: "Is this used?", size: 20 });
  } else if (kind === 8) {
    drawing.eraseAt(place(), 20, true);
  } else if (kind === 9 && drawing.startMove(place(), 60)) {
    drawing.moveTo(place());
    drawing.finishMove();
  } else if (random() < 0.7) {
    drawing.undo();
  } else if (random() < 0.8) {
    drawing.redo();
  } else {
    drawing.clearAll();
  }
}

function everyStroke({ strokes, draftStroke }: PresentationDrawing): DrawingStroke[] {
  const all = draftStroke === null ? strokes : [...strokes, draftStroke];
  return JSON.parse(JSON.stringify(all)) as DrawingStroke[];
}

describe("the steps from one list of strokes to the other", () => {
  test("RT-09.2 make the server's list the person's, whatever they draw, erase, undo and clear", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const random = randomNumbers(seed * 7919);
      const drawing = new PresentationDrawing();
      const server = new DrawingServerCopy();
      server.take([{ kind: "sharing", is_on: true }]);
      let sent: DrawingStroke[] = [];
      for (let message = 0; message < 60; message += 1) {
        const actionCount = Math.floor(random() * 4);
        for (let action = 0; action < actionCount; action += 1) {
          drawSomething(drawing, random);
        }
        const now = everyStroke(drawing);
        const steps = drawingSteps(sent, now);
        sent = applyDrawingSteps(sent, steps);
        expect(server.take(steps)).toBeNull();
        // Both halves of the way end with the same strokes in the same order.
        expect(greatestOffset(sent, now), `seed ${seed}`).toBeLessThan(0.03);
        expect(greatestOffset(server.strokes!, now), `seed ${seed}`).toBeLessThan(0.03);
      }
    }
  });

  test("nothing new is no step", () => {
    const strokes = [penStroke("first", line(3)), penStroke("second", line(4))];
    expect(drawingSteps(strokes, structuredClone(strokes))).toEqual([]);
  });

  test("a stroke that is drawn on is told by its new points alone", () => {
    const steps = drawingSteps([penStroke("first", line(3))], [penStroke("first", line(5))]);
    expect(steps).toEqual([{ kind: "add_points", id: "first", points: line(5).slice(3) }]);
  });

  test("a stroke that is moved is told by how far, without drifting away", () => {
    const start = line(50).map(({ x, y }) => ({ x: x * 1.003, y: y * 0.997 }));
    let sent = [penStroke("first", start)];
    for (let move = 1; move <= 500; move += 1) {
      const points = start.map(({ x, y }) => ({
        x: Math.round((x + move * 0.337) * 100) / 100,
        y: Math.round((y - move * 0.713) * 100) / 100,
      }));
      const steps = drawingSteps(sent, [penStroke("first", points)]);
      expect(steps.map(({ kind }) => kind)).toEqual(["move_stroke"]);
      sent = applyDrawingSteps(sent, steps) as typeof sent;
      expect(greatestOffset(sent, [penStroke("first", points)])).toBeLessThan(0.03);
    }
  });

  test("an arrow that grows is put again", () => {
    const arrow = (end: Point) => penStroke("arrow", [{ x: 0, y: 0 }, end], { tool: "arrow" });
    const grown = arrow({ x: 90, y: 20 });
    expect(drawingSteps([arrow({ x: 50, y: 10 })], [grown])).toEqual([
      { kind: "put_stroke", stroke: grown, before: null },
    ]);
  });

  test("RT-09.2 what undo brings back goes under the stroke it was under", () => {
    const [first, second, third, fourth] = ["a", "b", "c", "d"].map((id) => penStroke(id, line(2)));
    const steps = drawingSteps([first!, fourth!], [first!, second!, third!, fourth!]);
    expect(steps).toMatchObject([
      { kind: "put_stroke", stroke: { id: "b" }, before: "d" },
      { kind: "put_stroke", stroke: { id: "c" }, before: "d" },
    ]);
  });

  test("a long stroke is told in parts", () => {
    const long = penStroke("long", line(mostStepPoints * 2 + 5));
    const steps = drawingSteps([], [long]);
    expect(steps.map(({ kind }) => kind)).toEqual(["put_stroke", "add_points", "add_points"]);
    expect(applyDrawingSteps([], steps)).toEqual([long]);
    // Any beginning of the steps is a list to go on from.
    const begun = applyDrawingSteps([], steps.slice(0, 1));
    expect(applyDrawingSteps(begun, drawingSteps(begun, [long]))).toEqual([long]);
  });
});
