// The versions tagged before the restores that undo can take back, so a restore that has to stay says
// where the diagram before it is (RT-05.5, RT-07.6). They follow the history's steps by their label.
import { editorMessages } from "#lib/i18n/editor-messages.ts";

type Turn = "undo" | "redo";

export class RestoreSteps {
  /** The name of the version before each restore, null for one without; the last one is next. */
  readonly #next: Record<Turn, (string | null)[]> = { undo: [], redo: [] };

  /** A version took the diagram's place. */
  restored(versionBefore: string | null): void {
    this.#next.undo.push(versionBefore);
    this.#next.redo = [];
  }

  /** The version before the restore that this undo or redo is of; undefined for any other step. */
  versionBefore(kind: Turn, label: string | null): string | undefined {
    return this.#isRestore(label) ? (this.#next[kind].at(-1) ?? undefined) : undefined;
  }

  /** The step was undone or made again. */
  turned(kind: Turn, label: string | null): void {
    if (this.#isRestore(label)) {
      this.#next[kind === "undo" ? "redo" : "undo"].push(this.#next[kind].pop() ?? null);
    }
  }

  /** The step has to stay, and is not in the history any more. */
  refused(kind: Turn, label: string | null): void {
    if (this.#isRestore(label)) {
      this.#next[kind].pop();
    }
  }

  #isRestore(label: string | null): boolean {
    return label === editorMessages.versionHistory.restoreStep;
  }
}
