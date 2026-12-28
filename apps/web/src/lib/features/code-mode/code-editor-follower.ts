// Something that follows the code editor from outside, such as the cursors of the others (RT-02.4),
// which only a server and the design preview have.
import type { EditorView } from "@codemirror/view";

export type CodeEditorFollower = {
  /** An editor is on the page, until the returned function is called. */
  attach: (view: EditorView) => () => void;
};
