// Which rows of a long list are in the page, for the accounts of /settings/users (SV-10.6) and the
// discussions of a diagram (DS-02.6): those in view with a few around them, and the one the keyboard is
// at with its neighbors, wherever the list is scrolled to.
import { middleRows, visibleRows } from "./virtual-window.ts";

/** The rows drawn beyond the view on each side. */
const overscanRows = 5;
/** The most rows drawn for the view, however tall it is; with the kept ones still fewer than 60. */
const mostRowsInView = 50;
/** How close to the last loaded row the view comes before more are asked for. */
const rowsBeforeMore = 10;

export type WindowWithKeptRow = {
  /** The positions to draw, in order. */
  positions: number[];
  /** Whether the view is near the end of what is loaded. */
  isNearEnd: boolean;
};

export function windowWithKeptRow({
  offsets,
  viewTop,
  viewHeight,
  keptPosition,
}: {
  /** Where each row starts; the last entry is the height of the list. */
  offsets: readonly number[];
  /** The part of the list in view, from its top. */
  viewTop: number;
  viewHeight: number;
  /** The row the keyboard was at last, -1 for none. */
  keptPosition: number;
}): WindowWithKeptRow {
  const rowCount = offsets.length - 1;
  const { start, end } = middleRows(
    visibleRows(offsets, viewTop, viewHeight, overscanRows),
    mostRowsInView,
  );
  // The neighbors too, so that Tab goes on to the next row and not to one in view.
  const kept =
    keptPosition < 0
      ? []
      : [keptPosition - 1, keptPosition, keptPosition + 1].filter(
          (position) =>
            position >= 0 && position < rowCount && (position < start || position >= end),
        );
  const inView = Array.from({ length: end - start }, (_, index) => start + index);
  return {
    positions: [...inView, ...kept].sort((left, right) => left - right),
    isNearEnd: end >= rowCount - rowsBeforeMore,
  };
}
