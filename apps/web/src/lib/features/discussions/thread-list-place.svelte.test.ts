// The place in the list of discussions (DS-02.3, DS-02.6).
import { expect, test } from "vitest";

import { ThreadListPlace } from "./thread-list-place.svelte.ts";
import { threadListPadding } from "./thread-list-window.ts";

const threadIds = Array.from({ length: 100 }, (_, index) => `thread-${index}`);

test("DS-02.6 rows measured while the list is far down tell how far the view has to follow", () => {
  const place = new ThreadListPlace();
  place.takeHeights(new Map([["thread-0", 70]]), threadIds, false);
  // Row 50 is the first in view, and the 49 between were taken for 70 high.
  place.scrollTop = threadListPadding + 50 * 72;
  const moved = place.takeHeights(new Map([["thread-50", 90]]), threadIds, false);
  expect(moved).toBe(49 * 10);
  expect(place.offsetsOf(threadIds)[50]).toBe(50 * 72 + moved);
});

test("DS-02.6 at the top nothing moves, nor with heights that are known", () => {
  const place = new ThreadListPlace();
  expect(place.takeHeights(new Map([["thread-0", 100]]), threadIds, false)).toBe(0);
  place.scrollTop = 5_000;
  expect(place.takeHeights(new Map([["thread-0", 100]]), threadIds, false)).toBe(0);
});

test("DS-02.6 another width forgets the heights of the rows that are not drawn", () => {
  const place = new ThreadListPlace();
  expect(place.takeWidth(280)).toBe(true);
  expect(place.takeWidth(280)).toBe(false);
  place.takeHeights(new Map([["thread-0", 100]]), threadIds, false);
  expect(place.takeWidth(400)).toBe(true);
  place.takeHeights(new Map([["thread-1", 60]]), threadIds, true);
  expect(place.offsetsOf(threadIds)[1]).toBe(62);
});
