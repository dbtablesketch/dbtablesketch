// Which discussions of the list are in the page (DS-02.6): those in view with a few around them. The
// rest are space worked out from each row's height, as measured once drawn or estimated until then. The
// rows keep the look of a plain list with a gap between them and a padding around.
import { rowOffsets } from "#lib/features/shell/virtual-window.ts";

/** The gap between two rows, in pixels. */
export const threadRowGap = 2;
/** The space around the rows, in pixels. */
export const threadListPadding = 8;
/** The height of a row until one is measured: one line of the message between two small ones. */
const estimatedRowHeight = 74;

/**
 * Where each row starts below the padding, its gap included; the last entry is the end of them all. A
 * row that was not measured yet counts as high as the measured ones are on average.
 */
export function threadOffsets(
  threadIds: readonly string[],
  measuredHeights: ReadonlyMap<string, number>,
): number[] {
  let total = 0;
  for (const height of measuredHeights.values()) {
    total += height;
  }
  const typicalHeight =
    measuredHeights.size > 0 ? total / measuredHeights.size : estimatedRowHeight;
  return rowOffsets(
    threadIds,
    (threadId) => (measuredHeights.get(threadId) ?? typicalHeight) + threadRowGap,
  );
}

/** The height of the whole list with its padding, for these offsets. */
export function threadListHeight(offsets: readonly number[]): number {
  const end = offsets.at(-1) ?? 0;
  return Math.max(0, end - threadRowGap) + 2 * threadListPadding;
}
