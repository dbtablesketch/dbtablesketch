// The click that a browser makes of the end of a drag, which is none for the person who dragged.

/** How long that click is waited for. */
const clickMilliseconds = 300;

const options = { capture: true };

/** Keeps the next click from everything on the page. A key's click has the `detail` 0 and goes through. */
export function swallowNextClick(): void {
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
