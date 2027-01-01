// A stroke by hand as paths of a bounded length. A stroke that grows keeps every piece but its last, so
// neither the text of the path nor what the browser draws of it is made anew for the whole stroke.
import type { Point } from "./presentation-drawing.svelte.ts";

/** How many lines from point to point one piece has at most. */
export const mostPieceLines = 64;

export type StrokePiece = {
  /** The points it was made of, to know whether it is still the same. */
  first: Point;
  last: Point;
  pointCount: number;
  path: string;
};

/** The path from point to point. */
export function linePath(points: readonly Point[]): string {
  const [first, ...rest] = points;
  if (!first) {
    return "";
  }
  // A single click draws a dot: a zero-length segment with a round cap.
  const tail = rest.length > 0 ? rest : [first];
  return `M${first.x} ${first.y} ${tail.map((point) => `L${point.x} ${point.y}`).join(" ")}`;
}

/**
 * The pieces of a stroke, each beginning at the point where the one before ends. One that `before` has
 * stays the same object. Points are never changed: a stroke gets more of them at its end, or, when it is
 * moved, a new one for each. So a piece with the same ends is the same between them.
 */
export function strokePieces(
  points: readonly Point[],
  before: readonly StrokePiece[],
): StrokePiece[] {
  const pieces: StrokePiece[] = [];
  for (let start = 0; start === 0 || start < points.length - 1; start += mostPieceLines) {
    const end = Math.min(start + mostPieceLines, points.length - 1);
    const first = points[start];
    const last = points[end];
    if (first === undefined || last === undefined) {
      break;
    }
    const pointCount = end - start + 1;
    const known = before[pieces.length];
    const isKnown =
      known !== undefined &&
      known.first === first &&
      known.last === last &&
      known.pointCount === pointCount;
    pieces.push(
      isKnown ? known : { first, last, pointCount, path: linePath(points.slice(start, end + 1)) },
    );
  }
  return pieces;
}
