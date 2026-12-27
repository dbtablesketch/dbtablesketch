// Outlines as the PDF's path operators (EX-15.3).
import { describe, expect, test } from "vitest";

import { circleOperators, pathOperators, rectangleOperators } from "./path-operators.ts";

const linesOf = (operators: string) => operators.trimEnd().split("\n");

/** The point each operator ends at. */
function endPointsOf(operators: string): [number, number][] {
  return linesOf(operators)
    .filter((line) => line !== "h")
    .map((line) => {
      const numbers = line.split(" ").slice(0, -1).map(Number);
      return [numbers.at(-2)!, numbers.at(-1)!];
    });
}

describe("pathOperators", () => {
  test("EX-15.3 lines, absolute and relative, and the end of an outline", () => {
    expect(linesOf(pathOperators("M10 20L30 40H50V60h-5v-6l1 2Z"))).toEqual([
      "10 20 m",
      "30 40 l",
      "50 40 l",
      "50 60 l",
      "45 60 l",
      "45 54 l",
      "46 56 l",
      "h",
    ]);
  });

  test("EX-15.3 points after a move are lines, with or without spaces", () => {
    expect(linesOf(pathOperators("m9 18 6-6-6-6"))).toEqual(["9 18 m", "15 12 l", "9 6 l"]);
  });

  test("EX-15.3 a closed outline goes on from where it began", () => {
    expect(linesOf(pathOperators("M5 5h10v10zl1 1"))).toEqual([
      "5 5 m",
      "15 5 l",
      "15 15 l",
      "h",
      "6 6 l",
    ]);
  });

  test("EX-15.3 a quadratic curve becomes the same cubic one", () => {
    expect(linesOf(pathOperators("M0 0Q30 0 30 30"))).toEqual(["0 0 m", "20 0 30 10 30 30 c"]);
  });

  test("EX-15.3 a quarter turn is one curve, clockwise or not", () => {
    expect(linesOf(pathOperators("M0 10A10 10 0 0 1 10 0"))).toEqual([
      "0 10 m",
      "0 4.48 4.48 0 10 0 c",
    ]);
    expect(linesOf(pathOperators("M0 10A10 10 0 0 0 10 0"))).toEqual([
      "0 10 m",
      "5.52 10 10 5.52 10 0 c",
    ]);
  });

  test("EX-15.3 a large arc goes the long way round, and its flags may touch the next number", () => {
    const operators = pathOperators("M10 0a10 10 0 11-10 10");
    expect(endPointsOf(operators)).toEqual([
      [10, 0],
      [20, 10],
      [10, 20],
      [0, 10],
    ]);
  });

  test("EX-15.3 radii too short for an arc grow to reach its end", () => {
    const points = endPointsOf(pathOperators("M0 0A1 1 0 0 1 20 0"));
    expect(points).toEqual([
      [0, 0],
      [10, -10],
      [20, 0],
    ]);
  });

  test("EX-15.3 a command the image export does not write is refused", () => {
    expect(() => pathOperators("M0 0S1 1 2 2")).toThrow("S");
    expect(() => pathOperators("M0 0L1")).toThrow("lacks a number");
  });
});

describe("rectangles and circles", () => {
  test("EX-15.3 a plain rectangle is one operator, a rounded one has four curves", () => {
    expect(rectangleOperators({ x: 1, y: 2, width: 30, height: 40 })).toBe("1 2 30 40 re\n");
    const rounded = linesOf(rectangleOperators({ x: 0, y: 0, width: 30, height: 40 }, 8));
    expect(rounded.filter((line) => line.endsWith(" c"))).toHaveLength(4);
    expect(rounded.at(-1)).toBe("h");
  });

  test("EX-15.3 a radius is at most half of its side", () => {
    expect(rectangleOperators({ x: 0, y: 0, width: 10, height: 10 }, 40)).toBe(
      circleOperators(5, 5, 5),
    );
  });
});
