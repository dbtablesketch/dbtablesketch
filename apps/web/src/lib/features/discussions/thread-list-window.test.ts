// The space the rows of the list of discussions take (DS-02.6).
import { expect, test } from "vitest";

import {
  threadListHeight,
  threadListPadding,
  threadOffsets,
  threadRowGap,
} from "./thread-list-window.ts";

test("DS-02.6 a row starts below the measured ones before it, and others count as high as those", () => {
  const measured = new Map([
    ["first", 70],
    ["second", 90],
  ]);
  const offsets = threadOffsets(["first", "second", "third", "fourth"], measured);
  expect(offsets).toEqual([0, 72, 164, 246, 328]);
});

test("DS-02.6 the list is as high as its rows with the gaps between them and the padding", () => {
  const measured = new Map([["only", 70]]);
  expect(threadListHeight(threadOffsets(["only"], measured))).toBe(70 + 2 * threadListPadding);
  expect(threadListHeight(threadOffsets(["only", "other"], measured))).toBe(
    2 * 70 + threadRowGap + 2 * threadListPadding,
  );
  expect(threadListHeight(threadOffsets([], new Map()))).toBe(2 * threadListPadding);
});
