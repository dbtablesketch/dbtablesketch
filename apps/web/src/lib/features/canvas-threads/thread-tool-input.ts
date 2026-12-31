// The pointer and the keys while the Thread tool is chosen (DS-11.1, DS-11.2, DS-11.5). Both are taken on
// the window, before the canvas has them, so nothing is selected, moved or opened. A press goes on to the
// canvas, which pans with it.
import { isTyping } from "#lib/commands/shortcuts.ts";
import {
  canvasObjectOfStop,
  isOnDiagram,
  openLayerSelector,
  takePointer,
} from "#lib/features/discussions/choosing-input.ts";

import type { Place } from "./pin-places.ts";

export type ThreadToolInputPorts = {
  /** A click on the canvas, on whatever is there. */
  putAt: (clientX: number, clientY: number) => void;
  /** The pointer is used on the canvas, so no pin has to show where Enter would put one. */
  pointerMoved: () => void;
  /** An arrow key: one step to the side, down or up, or four. */
  moveBy: (steps: Place) => void;
  /** Enter. */
  putAimed: () => void;
  /** Escape. */
  leave: () => void;
};

const arrows: Readonly<Record<string, Place>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** As the keys that move a selected table. */
const stepsWithShift = 4;

/**
 * The buttons that can have the focus when the tool is chosen: its own, and a pin or a badge, as the pin
 * whose bubble was just closed. Enter puts the new pin there too, and Space opens them.
 */
const buttonsAtCanvas =
  "[data-thread-tool], [data-thread-pin], [data-discussion-badge], [data-finding-badge]";

/** Whether keys pressed there are meant for the canvas: nothing has the focus, or it, or one of those. */
const isAtCanvas = (target: Element): boolean =>
  target === document.body || isOnDiagram(target) || target.closest(buttonsAtCanvas) !== null;

/** Takes the input until it is stopped. */
export function listenForThreadTool(ports: ThreadToolInputPorts): () => void {
  const stopPointer = takePointer({
    click: (_target, { clientX, clientY, detail }) => {
      // The second click of a double-click would take the pin away again.
      if (detail <= 1) {
        ports.putAt(clientX, clientY);
      }
    },
  });
  /** From the Enter that put the pin until it is let go, since the field has the focus by then. */
  let isEnterHeld = false;

  function swallow(event: Event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function handleMove(event: PointerEvent) {
    // A browser also tells of a pointer that lies still, when something changes under it.
    const hasMoved = event.movementX !== 0 || event.movementY !== 0;
    if (hasMoved && event.target instanceof Element && isOnDiagram(event.target)) {
      ports.pointerMoved();
    }
  }

  function handleKey(event: KeyboardEvent) {
    const { target, key } = event;
    if (key === "Enter" && isEnterHeld && event.repeat) {
      swallow(event);
      return;
    }
    if (
      !(target instanceof Element) ||
      event.isComposing ||
      target.closest(openLayerSelector) !== null ||
      isTyping(target)
    ) {
      return;
    }
    if (key === "Escape") {
      swallow(event);
      ports.leave();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || !isAtCanvas(target)) {
      return;
    }
    const arrow = arrows[key];
    if (arrow !== undefined) {
      swallow(event);
      const steps = event.shiftKey ? stepsWithShift : 1;
      ports.moveBy({ x: arrow.x * steps, y: arrow.y * steps });
    } else if (key === "Enter") {
      swallow(event);
      if (!event.repeat) {
        isEnterHeld = true;
        ports.putAimed();
      }
    } else if (key === " " && canvasObjectOfStop(target) !== null) {
      // It would select the object.
      swallow(event);
    }
  }

  function handleKeyUp({ key }: KeyboardEvent) {
    if (key === "Enter") {
      isEnterHeld = false;
    }
  }

  const options = { capture: true };
  window.addEventListener("pointermove", handleMove, options);
  window.addEventListener("keydown", handleKey, options);
  window.addEventListener("keyup", handleKeyUp, options);
  return () => {
    stopPointer();
    window.removeEventListener("pointermove", handleMove, options);
    window.removeEventListener("keydown", handleKey, options);
    window.removeEventListener("keyup", handleKeyUp, options);
  };
}
