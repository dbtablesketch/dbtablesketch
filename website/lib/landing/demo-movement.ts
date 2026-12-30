// What the landing page's demos share to work out movement step by step, so lines and pointers stay
// together in every browser.

export type BoardPlace = { left: number; top: number };

/** One step of a movement, about 30 in a second. */
export const movementStepMs = 32;

/** Slow at both ends, as a hand moves a pointer. */
export function easeInOut(share: number): number {
  return share * share * (3 - 2 * share);
}

export function placeBetween(start: BoardPlace, end: BoardPlace, share: number): BoardPlace {
  return {
    left: Math.round((start.left + (end.left - start.left) * share) * 10) / 10,
    top: Math.round((start.top + (end.top - start.top) * share) * 10) / 10,
  };
}
