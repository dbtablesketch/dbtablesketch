// The pointer and Escape while a pin is dragged (DS-13.3). A press becomes a drag once it moved a little,
// and stays a click otherwise. All of it is taken on the window, so the drag goes on wherever the pointer
// is, and the canvas under it neither pans nor moves a table.

/** In pixels of the window, as a pointer event has it. */
export type PointerPlace = { clientX: number; clientY: number };

export type PinDragPorts = {
  start: () => void;
  moveTo: (place: PointerPlace) => void;
  drop: (place: PointerPlace) => void;
  /** Escape, or the browser took the pointer away. */
  cancel: () => void;
};

/** How far a press moves, in pixels, before it is a drag, as on the canvas. */
const dragPixels = 4;

/** How long the click that a browser makes of the end of a drag is waited for. */
const clickMilliseconds = 300;

const options = { capture: true };

/** The end of a drag is no click on the pin, which would open it. A key's click has the `detail` 0. */
function swallowNextClick(): void {
  function stop() {
    clearTimeout(timer);
    window.removeEventListener("click", swallow, options);
    window.removeEventListener("pointerdown", stop, options);
  }
  function swallow(event: MouseEvent) {
    if (event.detail > 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
      stop();
    }
  }
  const timer = setTimeout(stop, clickMilliseconds);
  window.addEventListener("click", swallow, options);
  window.addEventListener("pointerdown", stop, options);
}

/** Follows a press on a pin until it is let go. Answers what ends the drag without a drop. */
export function followPinPress(press: PointerEvent, ports: PinDragPorts): () => void {
  let state: "pressed" | "dragging" | "over" = "pressed";

  function handleMove(event: PointerEvent) {
    if (event.pointerId !== press.pointerId) {
      return;
    }
    const distance = Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY);
    if (state === "pressed" && distance > dragPixels) {
      state = "dragging";
      ports.start();
    }
    // Starting can find that nothing may be moved, and cancel it.
    if (isDragging()) {
      event.preventDefault();
      ports.moveTo(event);
    }
  }

  const isDragging = () => state === "dragging";

  function cancel() {
    const wasDragging = isDragging();
    state = "over";
    if (wasDragging) {
      ports.cancel();
    }
  }

  function handleUp(event: PointerEvent) {
    if (event.pointerId !== press.pointerId) {
      return;
    }
    stopListening();
    if (state !== "pressed") {
      swallowNextClick();
    }
    if (isDragging()) {
      state = "over";
      ports.drop(event);
    }
  }

  function handleLost(event: PointerEvent) {
    if (event.pointerId === press.pointerId) {
      stopListening();
      cancel();
    }
  }

  function handleKey(event: KeyboardEvent) {
    if (event.key === "Escape" && isDragging()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      cancel();
    }
  }

  function stopListening() {
    window.removeEventListener("pointermove", handleMove, options);
    window.removeEventListener("pointerup", handleUp, options);
    window.removeEventListener("pointercancel", handleLost, options);
    window.removeEventListener("keydown", handleKey, options);
    window.removeEventListener("blur", cancel);
  }

  window.addEventListener("pointermove", handleMove, options);
  window.addEventListener("pointerup", handleUp, options);
  window.addEventListener("pointercancel", handleLost, options);
  window.addEventListener("keydown", handleKey, options);
  window.addEventListener("blur", cancel);
  return cancel;
}
