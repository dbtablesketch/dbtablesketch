// The steps in which a jump's tables are drawn (CM-03.6).
import { expect, test } from "vitest";

import {
  areTouching,
  drawingOrder,
  linesTouching,
  nextStepSize,
  rectangleAround,
} from "./drawing-steps.ts";

const tableAt = (id: string, x: number, y: number) => ({
  id,
  position: { x, y },
  width: 200,
  height: 100,
});
const idsOf = (tables: { id: string }[]) => tables.map(({ id }) => id);

test("CM-03.6 a step grows while its work is short and halves after long work or a long frame", () => {
  expect(nextStepSize(2, 16.7, 3)).toBe(3);
  expect(nextStepSize(6, 16.7, 10)).toBe(6);
  expect(nextStepSize(6, 16.7, 20)).toBe(3);
  expect(nextStepSize(6, 50, 3)).toBe(3);
});

test("CM-03.6 a step grows on a slow computer too, where every frame is long", () => {
  expect(nextStepSize(1, 28, 5)).toBe(2);
});

test("CM-03.6 a step always has a table, and never more than 24", () => {
  expect(nextStepSize(1, 400, 3)).toBe(1);
  expect(nextStepSize(1, 16.7, 40)).toBe(1);
  expect(nextStepSize(24, 16.7, 1)).toBe(24);
});

test("CM-03.6 lines that may cross the view are told from those that do not reach it", () => {
  const view = { x: 1000, y: 0, w: 500, h: 500 };
  const tables = [tableAt("left", 0, 100), tableAt("right", 3000, 100), tableAt("far", 3000, 900)];
  const crossing = { source: "left", target: "right" };
  const beside = { source: "right", target: "far" };
  const bent = { source: "far", target: "right", data: { visibleSpan: {} } };
  const withoutTable = { source: "left", target: "gone" };
  expect(linesTouching([crossing, beside, bent, withoutTable], tables, view)).toEqual([
    crossing,
    bent,
  ]);
});

test("CM-03.6 tables in the area come first, nearest to the middle of the view first", () => {
  const view = { x: 0, y: 0, w: 1000, h: 800 };
  const { ordered, countInArea } = drawingOrder(
    [tableAt("away", 3000, 0), tableAt("corner", 0, 0), tableAt("middle", 400, 350)],
    view,
    view,
  );
  expect(idsOf(ordered)).toEqual(["middle", "corner", "away"]);
  expect(countInArea).toBe(2);
});

test("CM-03.6 a table that reaches into the area by its edge is in it", () => {
  const view = { x: 100, y: 100, w: 500, h: 500 };
  expect(drawingOrder([tableAt("edge", -50, 50)], view, view).countInArea).toBe(1);
});

test("CM-03.6 a view that only shares a corner with what is drawn touches it, one beside it does not", () => {
  const drawn = { x: 0, y: 0, w: 100, h: 100 };
  expect(areTouching({ x: 100, y: 100, w: 50, h: 50 }, drawn)).toBe(true);
  expect(areTouching({ x: 101, y: 0, w: 50, h: 50 }, drawn)).toBe(false);
  expect(areTouching({ x: 0, y: -51, w: 50, h: 50 }, drawn)).toBe(false);
});

test("CM-03.6 a glide's area holds where it is, where it ends and what lies between", () => {
  expect(
    rectangleAround({ x: 0, y: 500, w: 100, h: 100 }, { x: 900, y: 0, w: 100, h: 100 }),
  ).toEqual({ x: 0, y: 0, w: 1000, h: 600 });
});
