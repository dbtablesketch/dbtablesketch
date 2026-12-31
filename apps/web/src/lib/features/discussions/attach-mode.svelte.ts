// Attaching a discussion to something else (DS-05.3): the mode in which the canvas and the Tables list
// wait for one table, group or note, and Detach. It is no change of the diagram, so it changes no
// selection and is no undo step.
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import type { DiscussedObjectId, DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

import { anchorNotFoundCode } from "./discussion-problem.ts";
import type { ThreadState } from "./thread-state.svelte.ts";
import type { ThreadWords } from "./thread-words.ts";

/** Says what came of it, wherever the person looks by then. */
export type TellOfAttaching = (sentence: string, isProblem: boolean) => void;

export type AttachWords = Pick<ThreadWords, "attaching" | "gone">;

/** What has to stay as it is for somebody to choose. */
export type ChoosingConditions = { mayWrite: boolean; isOffline: boolean };

export class AttachMode {
  /** The discussion that something is chosen for, null while the mode is off. */
  thread = $state.raw<ThreadState | null>(null);

  readonly #tell: TellOfAttaching;
  readonly #words: AttachWords;

  constructor(tell: TellOfAttaching, words: AttachWords = discussionMessages) {
    this.#tell = tell;
    this.#words = words;
  }

  start(thread: ThreadState): void {
    if (!thread.isAttaching) {
      this.thread = thread;
    }
  }

  cancel(): void {
    this.thread = null;
  }

  /** Ends the mode with a sentence once choosing can lead to nothing; answers whether it did. */
  endUnless({ mayWrite, isOffline }: ChoosingConditions): boolean {
    if (this.thread === null || (mayWrite && !isOffline)) {
      return false;
    }
    this.cancel();
    const { notAllowed, offline } = this.#words.attaching;
    this.#tell(mayWrite ? offline : notAllowed, true);
    return true;
  }

  /** Ends the mode since somebody deleted the discussion, and says so: its panel may be closed. */
  endGone(): void {
    this.cancel();
    this.#tell(this.#words.gone, true);
  }

  /** Ends the mode with this object, whose name is null when it is not known. */
  async choose(object: DiscussedObjectId, name: string | null): Promise<void> {
    const { thread } = this;
    if (thread === null) {
      return;
    }
    this.cancel();
    const { attached, objectGone } = this.#words.attaching;
    await this.#attach(thread, object, attached(object.kind, name), objectGone(object.kind, name));
  }

  /** Puts the discussion on the whole diagram. */
  async detach(thread: ThreadState): Promise<void> {
    const { detached } = this.#words.attaching;
    await this.#attach(thread, { kind: "diagram" }, detached, null);
  }

  async #attach(
    thread: ThreadState,
    anchor: DiscussionAnchor,
    doneSentence: string,
    goneSentence: string | null,
  ): Promise<void> {
    if (thread.isAttaching) {
      return;
    }
    const problem = await thread.attach(anchor);
    if (problem === null) {
      this.#tell(doneSentence, false);
    } else {
      const isObjectGone = problem.code === anchorNotFoundCode;
      this.#tell(isObjectGone && goneSentence !== null ? goneSentence : problem.reason, true);
    }
  }
}
