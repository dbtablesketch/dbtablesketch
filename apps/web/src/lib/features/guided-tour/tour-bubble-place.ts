// Where a step's bubble goes: beside its control where there is room, and never over it. Where no side
// has room, and on a phone, it stands at the bottom, and the part of the control above it is lit.

export type Box = { left: number; top: number; width: number; height: number };
export type Size = { width: number; height: number };
export type TourBubblePlace = {
  bubble: { left: number; top: number; width: number };
  /** The lit part of the page; null while the step has no control to point at. */
  litArea: Box | null;
};

const bubbleWidth = 320;
/** Between the bubble and the window's edges, and between it and the lit area. */
const margin = 12;
/** The lit area is a little larger than the control. */
const litPadding = 4;
/** Below this width the bubble always stands at the bottom (the `sm` breakpoint). */
const narrowWindowWidth = 640;
/** Less of a control than this above the bubble does not show it. */
const smallestLitHeight = 24;

function overlapOf(box: Box, other: Box): Box | null {
  const left = Math.max(box.left, other.left);
  const top = Math.max(box.top, other.top);
  const width = Math.min(box.left + box.width, other.left + other.width) - left;
  const height = Math.min(box.top + box.height, other.top + other.height) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

const clamp = (position: number, most: number) => Math.max(margin, Math.min(position, most));

/** Whether `inner` lies in `outer` with every edge. */
export function isInside(inner: Box, outer: Box): boolean {
  return (
    inner.left >= outer.left &&
    inner.top >= outer.top &&
    inner.left + inner.width <= outer.left + outer.width &&
    inner.top + inner.height <= outer.top + outer.height
  );
}

/** Whether they have a point in common; a straight line, without a width or a height, can too. */
export function doTouch(box: Box, other: Box): boolean {
  return (
    box.left <= other.left + other.width &&
    box.left + box.width >= other.left &&
    box.top <= other.top + other.height &&
    box.top + box.height >= other.top
  );
}

/** The part of the window that a bubble at the bottom of a narrow one leaves free. */
export function freeArea(bubbleHeight: number, pageWindow: Size): Box {
  const takenHeight = pageWindow.width < narrowWindowWidth ? bubbleHeight + 2 * margin : 0;
  return { left: 0, top: 0, width: pageWindow.width, height: pageWindow.height - takenHeight };
}

export function placeTourBubble(
  control: Box | null,
  bubbleHeight: number,
  pageWindow: Size,
): TourBubblePlace {
  const width = Math.min(bubbleWidth, pageWindow.width - 2 * margin);
  const lastLeft = pageWindow.width - width - margin;
  const lastTop = pageWindow.height - bubbleHeight - margin;
  const litArea =
    control &&
    overlapOf(
      {
        left: control.left - litPadding,
        top: control.top - litPadding,
        width: control.width + 2 * litPadding,
        height: control.height + 2 * litPadding,
      },
      { left: 0, top: 0, ...pageWindow },
    );

  if (litArea && pageWindow.width >= narrowWindowWidth) {
    const alignedLeft = clamp(litArea.left, lastLeft);
    const alignedTop = clamp(litArea.top, lastTop);
    const below = litArea.top + litArea.height + margin;
    const right = litArea.left + litArea.width + margin;
    const left = litArea.left - margin - width;
    const above = litArea.top - margin - bubbleHeight;
    if (below <= lastTop) {
      return { bubble: { left: alignedLeft, top: below, width }, litArea };
    }
    if (right <= lastLeft) {
      return { bubble: { left: right, top: alignedTop, width }, litArea };
    }
    if (left >= margin) {
      return { bubble: { left, top: alignedTop, width }, litArea };
    }
    if (above >= margin) {
      return { bubble: { left: alignedLeft, top: above, width }, litArea };
    }
  }

  const middle = (pageWindow.width - width) / 2;
  const atBottom = { left: middle, top: lastTop, width };
  if (litArea === null) {
    return { bubble: atBottom, litArea: null };
  }
  const aboveBubble = { left: 0, top: 0, width: pageWindow.width, height: lastTop - margin };
  const litAbove = overlapOf(litArea, aboveBubble);
  if (litAbove && litAbove.height >= Math.min(smallestLitHeight, litArea.height)) {
    return { bubble: atBottom, litArea: litAbove };
  }
  // A control at the bottom of the window: the bubble stands at the top in its place.
  const belowBubbleTop = bubbleHeight + 2 * margin;
  const litBelow = overlapOf(litArea, {
    left: 0,
    top: belowBubbleTop,
    width: pageWindow.width,
    height: pageWindow.height - belowBubbleTop,
  });
  return { bubble: { left: middle, top: margin, width }, litArea: litBelow };
}
