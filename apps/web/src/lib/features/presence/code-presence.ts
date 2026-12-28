// The cursors in the code of a live diagram (RT-02.4): where this person's is in the server's text, for
// the others, and where theirs are in the text of this editor. The two texts differ by what was typed
// here and is not confirmed, which the core tells (`live.read_code_edits`) for each pair of revisions.
import type { EditorView, ViewUpdate } from "@codemirror/view";
import type {
  LiveBatchMessage,
  LiveCodeEdits,
  LivePosition,
  TextChange,
} from "@dbtablesketch/core-protocol";

import type { CodeSync } from "#lib/features/code-mode/code-sync.svelte.ts";
import type { CodeEditorFollower } from "#lib/features/code-mode/code-editor-follower.ts";
import { isSame } from "#lib/state/is-same.ts";

import { placeAfter, placeBefore } from "./moved-code-place.ts";
import { codeChangesOf, OtherCodePlaces, rangeAfter, type CodeRange } from "./other-code-places.ts";
import type { OtherCodeSelection } from "./present-people-list.ts";
import { browserTimers, type PresenceTimers } from "./presence-timers.ts";

/** How long to wait for a text that is on its way between the core and the editor. */
const askAgainMilliseconds = 150;

type CodeCursorsModule = typeof import("./code-cursors.ts");
export type OwnCodePosition = Pick<LivePosition, "code_selection" | "code_revision">;

const nowhere: OwnCodePosition = { code_selection: null, code_revision: null };

export type CodePresenceOptions = {
  sync: Pick<CodeSync, "textRevision" | "placeInCore" | "placeFromCore">;
  readCodeEdits: () => Promise<LiveCodeEdits>;
  areOtherCursorsShown: () => boolean;
  /** This person's place in the code is another one. */
  noteChange: () => void;
  loadCursors: () => Promise<CodeCursorsModule>;
  timers?: PresenceTimers;
};

type ShownEditor = { view: EditorView; cursors: CodeCursorsModule };

export class CodePresence implements CodeEditorFollower {
  readonly #options: CodePresenceOptions;
  readonly #timers: PresenceTimers;
  readonly #others = new OtherCodePlaces();
  #isSomebodyHere = false;
  #editor: ShownEditor | null = null;
  /** Whether the person was in the code since the editor is on the page. */
  #wasInCode = false;
  #own = nowhere;
  /** Whether the others cannot know this person's place by moving the last one along. */
  #isOwnToBeTold = false;
  /** How the two texts differ; null when that is to be asked. */
  #edits: LiveCodeEdits | null = null;
  #batchCount = 0;
  #isUpdating = false;
  #isUpdateDue = false;
  #askAgainTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: CodePresenceOptions) {
    this.#options = options;
    this.#timers = options.timers ?? browserTimers;
  }

  /** Where the person is in the code, as the others are told. */
  get ownPosition(): OwnCodePosition {
    return this.#own;
  }

  /** The code editor is on the page, until the returned function is called. */
  readonly attach = (view: EditorView): (() => void) => {
    let isAttached = true;
    let stopFollowing = () => {};
    void this.#options.loadCursors().then(
      (cursors) => {
        if (!isAttached) {
          return;
        }
        stopFollowing = cursors.followCodeEditor(view, this.#follow);
        this.#editor = { view, cursors };
        this.#wasInCode = view.hasFocus;
        this.showOthersAnew();
      },
      // The code is there without the others' cursors.
      () => undefined,
    );
    return () => {
      isAttached = false;
      stopFollowing();
      if (this.#editor?.view === view) {
        this.#editor = null;
        this.#moveOwnTo(nowhere);
      }
    };
  };

  /** Where everybody else is, as the server told last. */
  takeOthers(selections: readonly OtherCodeSelection[], isSomebodyHere: boolean): void {
    this.#isSomebodyHere = isSomebodyHere;
    const goneIds = this.#others.take(selections);
    if (this.#editor !== null && goneIds.length > 0) {
      const { view, cursors } = this.#editor;
      cursors.changeCodeCursors(view, { removedIds: goneIds });
    }
    this.#update();
  }

  /** The document has this batch now. */
  takeBatch(message: LiveBatchMessage, isOwn: boolean): void {
    this.#edits = null;
    this.#batchCount += 1;
    this.#others.takeBatch(message);
    const { code_selection: range, code_revision: revision } = this.#own;
    const changes = codeChangesOf(message);
    if (range !== null && revision === message.revision - 1 && changes !== null && !isOwn) {
      // Moved as the others move it, so they need not be told.
      const movedRange = rangeAfter(range, changes, false);
      this.#own = { code_selection: movedRange, code_revision: message.revision };
    } else {
      this.#isOwnToBeTold = true;
    }
    this.#update();
  }

  /** The others' cursors are to be shown, or not any more. */
  showOthersAnew(): void {
    if (this.#editor !== null) {
      const { view, cursors } = this.#editor;
      cursors.changeCodeCursors(view, { removedIds: "all" });
      this.#others.showAllAnew();
      this.#update();
    }
  }

  close(): void {
    this.#editor = null;
    this.#stopWaiting();
  }

  readonly #follow = (update: ViewUpdate): void => {
    this.#wasInCode ||= update.view.hasFocus;
    if (update.selectionSet || update.docChanged || update.focusChanged) {
      this.#update();
    }
  };

  /** One update at a time; whatever changes meanwhile has one more. */
  #update(): void {
    this.#isUpdateDue = true;
    if (!this.#isUpdating) {
      this.#isUpdating = true;
      void this.#runUpdates();
    }
  }

  async #runUpdates(): Promise<void> {
    while (this.#isUpdateDue && this.#editor !== null && this.#isSomebodyHere) {
      this.#isUpdateDue = false;
      const edits = await this.#readEdits();
      if (edits === null) {
        if (this.#isUpdateDue) {
          continue;
        }
        this.#askAgainLater();
        break;
      }
      // While nobody can tell how the texts differ, everybody stays where they were.
      if (this.#editor !== null && edits === this.#edits && edits.changes !== null) {
        this.#placeOwn(this.#editor.view, edits.revision, edits.changes);
        this.#placeOthers(this.#editor, edits.revision, edits.changes);
      }
    }
    this.#isUpdating = false;
  }

  /** Null while the text of the core is not the one in the editor, or the core has no answer. */
  async #readEdits(): Promise<LiveCodeEdits | null> {
    const { sync, readCodeEdits } = this.#options;
    if (this.#edits === null || this.#edits.text_revision !== sync.textRevision) {
      const batchCount = this.#batchCount;
      try {
        const edits = await readCodeEdits();
        // The answer may be about the text before a batch that came meanwhile.
        this.#edits = batchCount === this.#batchCount ? edits : null;
      } catch {
        this.#edits = null;
      }
    }
    return this.#edits?.text_revision === sync.textRevision ? this.#edits : null;
  }

  #placeOwn(view: EditorView, revision: number, changes: readonly TextChange[]): void {
    if (!this.#wasInCode) {
      return;
    }
    const { from, to } = view.state.selection.main;
    const placeOnServer = (position: number) =>
      placeBefore(this.#options.sync.placeInCore(position), changes);
    this.#moveOwnTo({
      code_selection: { from: placeOnServer(from), to: placeOnServer(to) },
      code_revision: revision,
    });
  }

  #moveOwnTo(position: OwnCodePosition): void {
    if (this.#isOwnToBeTold || !isSame(position, this.#own)) {
      this.#isOwnToBeTold = false;
      this.#own = position;
      this.#options.noteChange();
    }
  }

  #placeOthers(
    { view, cursors }: ShownEditor,
    revision: number,
    changes: readonly TextChange[],
  ): void {
    if (!this.#options.areOtherCursorsShown()) {
      return;
    }
    const { sync } = this.#options;
    const placeHere = (position: number) =>
      sync.placeFromCore(placeAfter(position, changes, -1), -1);
    const places = this.#others.newPlacesAt(revision);
    const shown = places.map((place) => {
      const { connectionId, person } = place.selection;
      const range: CodeRange = {
        from: placeHere(place.range.from),
        to: placeHere(place.range.to),
      };
      place.isNew = false;
      return { connectionId, name: person.name, colorNumber: person.colorNumber, ...range };
    });
    if (shown.length > 0) {
      cursors.changeCodeCursors(view, { placed: shown });
    }
  }

  #askAgainLater(): void {
    this.#stopWaiting();
    this.#askAgainTimer = this.#timers.setTimer(() => {
      this.#askAgainTimer = null;
      this.#edits = null;
      this.#update();
    }, askAgainMilliseconds);
  }

  #stopWaiting(): void {
    if (this.#askAgainTimer !== null) {
      this.#timers.clearTimer(this.#askAgainTimer);
      this.#askAgainTimer = null;
    }
  }
}
