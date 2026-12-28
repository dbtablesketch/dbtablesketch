// The pretend people's cursors in the preview's code (`?show=people`, RT-02.4): each is at a text of the
// online shop, and stays there while lines are added above it.
import type { EditorView } from "@codemirror/view";

import type { CodeEditorFollower } from "#lib/features/code-mode/code-editor-follower.ts";
import { loadCodeCursors } from "#lib/features/presence/load-presence.ts";
import type { PresentPerson } from "#lib/features/presence/present-people-list.ts";

/** What each has selected in the code, or only the cursor behind it. */
const placesInCode: Record<string, { text: string; isSelected: boolean }> = {
  sara: { text: "Table orders", isSelected: true },
  omar: { text: "Table users", isSelected: false },
};

export class PreviewCodeCursors implements CodeEditorFollower {
  readonly #people: readonly PresentPerson[];
  #isShown = true;
  #show: (() => void) | null = null;

  constructor(people: readonly PresentPerson[]) {
    this.#people = people;
  }

  /** View > Show other cursors. */
  setShown(isShown: boolean): void {
    this.#isShown = isShown;
    this.#show?.();
  }

  readonly attach = (view: EditorView): (() => void) => {
    let stopFollowing = () => {};
    let isAttached = true;
    void loadCodeCursors?.().then(({ changeCodeCursors, followCodeEditor }) => {
      if (!isAttached) {
        return;
      }
      stopFollowing = followCodeEditor(view, () => {});
      this.#show = () =>
        changeCodeCursors(view, {
          removedIds: "all",
          placed: this.#isShown ? this.#cursorsIn(view.state.doc.toString()) : [],
        });
      this.#show();
    });
    return () => {
      isAttached = false;
      this.#show = null;
      stopFollowing();
    };
  };

  #cursorsIn(code: string) {
    return this.#people.flatMap(({ userId, name, colorNumber }) => {
      const place = placesInCode[userId];
      // At the start of a line, since the comment that shows the syntax may have the same words.
      const lineBreak = place === undefined ? -1 : code.indexOf(`\n${place.text}`);
      if (place === undefined || lineBreak < 0) {
        return [];
      }
      const start = lineBreak + 1;
      const to = start + place.text.length;
      const from = place.isSelected ? start : to;
      return [{ connectionId: userId, name, colorNumber, from, to }];
    });
  }
}
