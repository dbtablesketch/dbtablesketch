// Which rows of a long list are in the page (SV-10.6, DS-02.6).
import { expect, test } from "vitest";

import { rowOffsets } from "./virtual-window.ts";
import { windowWithKeptRow } from "./window-with-kept-row.ts";

const rowHeight = 60;
const offsetsOf = (count: number) => rowOffsets(Array.from({ length: count }), () => rowHeight);

test("SV-10.6 of 500 accounts those in view are in the page, with five more on each side", () => {
  const { positions, isNearEnd } = windowWithKeptRow({
    offsets: offsetsOf(500),
    viewTop: 100 * rowHeight,
    viewHeight: 10 * rowHeight,
    keptPosition: -1,
  });
  expect(positions).toEqual(Array.from({ length: 21 }, (_, index) => 95 + index));
  expect(isNearEnd).toBe(false);
});

test("SV-10.6 the account the keyboard is at stays with its neighbors, in the list's order", () => {
  const window = (keptPosition: number) =>
    windowWithKeptRow({ offsets: offsetsOf(500), viewTop: 6000, viewHeight: 60, keptPosition });
  expect(window(3).positions.slice(0, 4)).toEqual([2, 3, 4, 95]);
  expect(window(0).positions.slice(0, 3)).toEqual([0, 1, 95]);
  expect(window(499).positions.slice(-2)).toEqual([498, 499]);
  // One in view is there once.
  expect(new Set(window(100).positions).size).toBe(window(100).positions.length);
});

test("SV-10.6 however tall the view, fewer than 60 accounts are in the page", () => {
  const { positions } = windowWithKeptRow({
    offsets: offsetsOf(500),
    viewTop: 6000,
    viewHeight: 100_000,
    keptPosition: 3,
  });
  expect(positions.length).toBeLessThan(60);
});

test("SV-10.6 more accounts are asked for as the end comes near", () => {
  const isNearEnd = (viewTop: number) =>
    windowWithKeptRow({ offsets: offsetsOf(50), viewTop, viewHeight: 600, keptPosition: -1 })
      .isNearEnd;
  expect(isNearEnd(0)).toBe(false);
  expect(isNearEnd(40 * rowHeight)).toBe(true);
});
