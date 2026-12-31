import { expect, test } from "vitest";

import { newObjectId } from "#lib/core";

import { pinColorNumber } from "./pin-colors.ts";

test("DS-12.1 a pin has the color its person has while they are here", () => {
  expect(pinColorNumber("raihan", new Map([["raihan", 5]]))).toBe(5);
});

test("DS-12.1 the color of somebody who is away is the same every time, and a deleted account has the first", () => {
  const nobody = new Map<string, number>();
  const userIds = Array.from({ length: 200 }, () => newObjectId());
  const colors = userIds.map((userId) => pinColorNumber(userId, nobody));
  expect(userIds.map((userId) => pinColorNumber(userId, nobody))).toEqual(colors);
  // Ids made one after the other begin alike, and yet all eight colors are there.
  expect([...new Set(colors)].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(pinColorNumber(null, nobody)).toBe(1);
});
