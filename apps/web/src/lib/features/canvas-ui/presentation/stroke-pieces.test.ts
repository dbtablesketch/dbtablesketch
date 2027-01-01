import { describe, expect, test } from "vitest";

import type { Point } from "./presentation-drawing.svelte.ts";
import { linePath, mostPieceLines, strokePieces } from "./stroke-pieces.ts";

const line = (count: number): Point[] =>
  Array.from({ length: count }, (_nothing, index) => ({ x: index, y: index * 2 }));

/** The places a path goes through. */
const placesOf = (path: string) =>
  [...path.matchAll(/[ML](\S+) (\S+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));

describe("the pieces of a stroke by hand", () => {
  test("a short stroke is one path, and a click is a dot", () => {
    expect(strokePieces([], [])).toEqual([]);
    expect(strokePieces([{ x: 3, y: 4 }], []).map(({ path }) => path)).toEqual(["M3 4 L3 4"]);
    const points = line(mostPieceLines + 1);
    expect(strokePieces(points, []).map(({ path }) => path)).toEqual([linePath(points)]);
  });

  test("the pieces together go through every point, each from where the last one ended", () => {
    for (const count of [mostPieceLines + 2, mostPieceLines * 2 + 1, mostPieceLines * 3 + 20]) {
      const points = line(count);
      const places = strokePieces(points, []).map(({ path }) => placesOf(path));
      places.slice(1).forEach((piece, index) => expect(piece[0]).toEqual(places[index]!.at(-1)));
      expect(places.flatMap((piece, index) => (index === 0 ? piece : piece.slice(1)))).toEqual(
        points,
      );
    }
  });

  test("RT-09.11 only the last piece of a growing stroke is made anew", () => {
    const points = line(3000);
    const before = strokePieces(points, []);
    const after = strokePieces([...points, { x: 5000, y: 1 }], before);
    expect(after).toHaveLength(before.length);
    after.slice(0, -1).forEach((piece, index) => expect(piece).toBe(before[index]));
    expect(placesOf(after.at(-1)!.path).at(-1)).toEqual({ x: 5000, y: 1 });
  });

  test("a stroke that was moved, or lost points, has no old piece in it", () => {
    const points = line(200);
    const before = strokePieces(points, []);
    const moved = points.map(({ x, y }) => ({ x: x + 10, y }));
    expect(strokePieces(moved, before)).toEqual(strokePieces(moved, []));
    const shorter = points.slice(0, 100);
    expect(strokePieces(shorter, before)).toEqual(strokePieces(shorter, []));
  });
});
