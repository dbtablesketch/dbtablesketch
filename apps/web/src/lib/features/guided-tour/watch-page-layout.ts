// Says when something on the page may have moved, so a step's control is measured then and not with
// each frame. Panels, the canvas and dialogs move by a change of the document, such as the style that
// pans the canvas; the window and what scrolls say so themselves.

/** Calls `onChange` once now and then once per frame in which something changed. Returns what ends it. */
export function watchPageLayout(onChange: () => void): () => void {
  let frame: number | null = null;
  function noteChange() {
    frame ??= requestAnimationFrame(() => {
      frame = null;
      onChange();
    });
  }
  const observer = new MutationObserver(noteChange);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  window.addEventListener("resize", noteChange);
  document.addEventListener("scroll", noteChange, { capture: true, passive: true });
  noteChange();

  return () => {
    observer.disconnect();
    window.removeEventListener("resize", noteChange);
    document.removeEventListener("scroll", noteChange, { capture: true });
    if (frame !== null) {
      cancelAnimationFrame(frame);
    }
  };
}
