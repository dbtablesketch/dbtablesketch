// Brings a control of the canvas that the keyboard reaches into view (TH-04.1, #1097): a group's
// or a note's palette button and toolbar, a header, a comment icon. The browser scrolls the
// canvas's wrapper to a focused element, as it does on the design preview, but Svelte Flow puts
// every scroll of it back, so the view pans here instead. Tables are not among them: Tab brings
// each to the middle of the view itself (`canvas-keyboard.ts`).
import type { Rect } from "@dbtablesketch/core-protocol";

/**
 * Room left between the control and the edges of the canvas, in screen pixels: enough to clear the
 * canvas's own toolbar at the top and its zoom buttons at the bottom.
 */
const marginOnScreen = 60;

export interface FocusedControlContext {
  /** The diagram rectangle on screen, or the one a running glide ends on. */
  viewRect(): Rect;
  /** Puts the middle of a box in the middle of the view, at the current zoom. */
  centerOn(box: Rect): void;
}

/**
 * The smallest distance the view moves to show a whole box with `margin` around it: 0 on an axis
 * where the box is in view already, or fills the view from edge to edge.
 */
export function distanceIntoView(box: Rect, view: Rect, margin: number): { x: number; y: number } {
  return {
    x: distanceAlongAxis(box.x, box.x + box.w, view.x, view.x + view.w, margin),
    y: distanceAlongAxis(box.y, box.y + box.h, view.y, view.y + view.h, margin),
  };
}

function distanceAlongAxis(
  boxStart: number,
  boxEnd: number,
  viewStart: number,
  viewEnd: number,
  margin: number,
): number {
  const isPastStart = boxStart < viewStart;
  const isPastEnd = boxEnd > viewEnd;
  if (isPastStart === isPastEnd) {
    return 0;
  }
  const distanceToStart = boxStart - margin - viewStart;
  const distanceToEnd = boxEnd + margin - viewEnd;
  // A box longer than the view stops at its nearer edge, so what was in view stays there.
  return isPastEnd
    ? Math.min(distanceToEnd, Math.max(0, distanceToStart))
    : Math.max(distanceToStart, Math.min(0, distanceToEnd));
}

/**
 * Pans to each control inside `root` that gets the focus from the keyboard and is out of view. A
 * press of the pointer pans nothing, also when it opens a text field, which the browser gives the
 * look of keyboard focus. Returns what stops it.
 */
export function keepFocusedControlInView(
  root: HTMLElement,
  context: FocusedControlContext,
): () => void {
  let isKeyboardInUse = false;
  const handleKeyDown = () => {
    isKeyboardInUse = true;
  };
  const handlePointerDown = () => {
    isKeyboardInUse = false;
  };
  const handleFocusIn = (event: FocusEvent) => {
    const control = event.target;
    if (
      !isKeyboardInUse ||
      !(control instanceof HTMLElement) ||
      control.matches(".svelte-flow__node")
    ) {
      return;
    }
    const zoomedLayer = control.closest<HTMLElement>(".svelte-flow__viewport");
    if (!zoomedLayer || zoomedLayer.offsetWidth === 0) {
      return;
    }
    // Measured from the zoomed layer, so neither the browser's scroll nor a running glide counts.
    const layerBox = zoomedLayer.getBoundingClientRect();
    const zoom = layerBox.width / zoomedLayer.offsetWidth;
    const controlBox = control.getBoundingClientRect();
    const view = context.viewRect();
    const distance = distanceIntoView(
      {
        x: (controlBox.left - layerBox.left) / zoom,
        y: (controlBox.top - layerBox.top) / zoom,
        w: controlBox.width / zoom,
        h: controlBox.height / zoom,
      },
      view,
      marginOnScreen / zoom,
    );
    if (distance.x !== 0 || distance.y !== 0) {
      context.centerOn({ ...view, x: view.x + distance.x, y: view.y + distance.y });
    }
  };
  document.addEventListener("keydown", handleKeyDown, { capture: true });
  document.addEventListener("pointerdown", handlePointerDown, { capture: true });
  root.addEventListener("focusin", handleFocusIn);
  return () => {
    document.removeEventListener("keydown", handleKeyDown, { capture: true });
    document.removeEventListener("pointerdown", handlePointerDown, { capture: true });
    root.removeEventListener("focusin", handleFocusIn);
  };
}
