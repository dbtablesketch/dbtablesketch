// The mark that stands for folded code, and opens it again (CM-06.3).
import type { EditorView } from "@codemirror/view";

/**
 * As the editor's own mark, but it opens at the press. The press also puts the cursor beside the mark,
 * the editor then draws the line anew with its brackets marked, and WebKit, Safari's engine, sends no
 * click for a mark that was drawn anew in between. The click stays for who presses it without a pointer.
 */
export function foldedCodeMark(view: EditorView, unfold: (event: Event) => void): HTMLElement {
  const mark = document.createElement("span");
  mark.className = "cm-foldPlaceholder";
  mark.textContent = "…";
  mark.title = view.state.phrase("unfold");
  mark.setAttribute("aria-label", view.state.phrase("folded code"));
  mark.addEventListener("mousedown", (event) => {
    if (event.button === 0) {
      unfold(event);
      view.focus();
    }
  });
  mark.addEventListener("click", unfold);
  return mark;
}
