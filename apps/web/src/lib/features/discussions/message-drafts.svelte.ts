// What somebody has typed and not sent, for each thread, for a new one and for each message that is
// being changed. It outlives the thread and the panel it was typed in, stays in memory only (D5 of the
// discussions-panel plan) and goes when it was sent or given up.
import { SvelteMap } from "svelte/reactivity";

import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

import {
  anchorNotFoundCode,
  discussionProblemOf,
  type DiscussionProblem,
} from "./discussion-problem.ts";

/** The ids a text is sent with. An answer uses only the message's. */
export type DraftIds = { threadId: string; messageId: string };

export type SentText = DraftIds & { text: string };

/** What the drafts need from outside: ids as the server takes them, and words. */
export type DraftTools = {
  /** A new UUID v7. */
  makeId(): string;
  unexpectedAnswer: string;
};

export class MessageDraft {
  text = $state("");
  /**
   * The text that is on its way, null when none is. It is in `text` too until it is stored, so the
   * field is empty to look at and takes nothing meanwhile.
   */
  sending = $state.raw<SentText | null>(null);
  /** Why the text was not stored. */
  problem = $state.raw<DiscussionProblem | null>(null);

  /** What the message had before, for one that is being changed. */
  readonly originalText: string;
  readonly #tools: DraftTools;
  /**
   * The ids of the last text sent. Another text gets others, or its answer would be the old one, and so
   * does another target unless the last one is known to have none of it (null).
   */
  #lastSent: (SentText & { target: string | null }) | null = null;

  constructor(tools: DraftTools, originalText = "") {
    this.#tools = tools;
    this.originalText = originalText;
    this.text = originalText;
  }

  /** Whether something would be lost with it. */
  get isUnsent(): boolean {
    return this.text.trim() !== "" && this.text !== this.originalText;
  }

  /**
   * Sends the text and answers what the server stored, null when it did not. The text stays until it is
   * stored; sent again as it was to the same target, it goes out with the same ids, so a lost answer
   * doubles nothing.
   */
  async send<Stored>(
    request: (sentText: SentText) => Promise<Stored>,
    target = "",
  ): Promise<Stored | null> {
    if (this.sending !== null || this.text.trim() === "") {
      return null;
    }
    const sentText = this.#sentTextFor(target);
    this.sending = sentText;
    this.problem = null;
    try {
      const stored = await request(sentText);
      this.#lastSent = null;
      // What was typed in the meantime is the next text.
      if (this.text === sentText.text) {
        this.text = "";
      }
      return stored;
    } catch (error) {
      if (this.text !== sentText.text) {
        this.text = [sentText.text, this.text].filter((text) => text.trim() !== "").join("\n\n");
      }
      this.problem = discussionProblemOf(error, this.#tools.unexpectedAnswer);
      if (this.problem.code === "id_taken") {
        this.#lastSent = null;
      } else if (this.problem.code === anchorNotFoundCode && this.#lastSent !== null) {
        // Nothing was stored, so the same ids serve for what it is about instead (DS-05.5).
        this.#lastSent = { ...this.#lastSent, target: null };
      }
      return null;
    } finally {
      this.sending = null;
    }
  }

  #sentTextFor(target: string): SentText {
    const last = this.#lastSent;
    const isSentAgain =
      last !== null && last.text === this.text && (last.target === null || last.target === target);
    const sentText: SentText = isSentAgain
      ? { threadId: last.threadId, messageId: last.messageId, text: last.text }
      : { threadId: this.#tools.makeId(), messageId: this.#tools.makeId(), text: this.text };
    this.#lastSent = { ...sentText, target };
    return sentText;
  }
}

/** The first message of a thread that does not exist yet. */
export class NewThreadDraft extends MessageDraft {
  /** What the thread will be about. */
  anchor = $state.raw<DiscussionAnchor>({ kind: "diagram" });

  /** Makes it about this. That the server did not have another object says nothing any more. */
  setAnchor(anchor: DiscussionAnchor): void {
    if (this.problem?.code === anchorNotFoundCode && !isSameAnchor(this.anchor, anchor)) {
      this.problem = null;
    }
    this.anchor = anchor;
  }
}

const isSameAnchor = (first: DiscussionAnchor, second: DiscussionAnchor): boolean =>
  first.kind === "diagram" || second.kind === "diagram"
    ? first.kind === second.kind
    : first.kind === second.kind && first.id === second.id;

export class MessageDrafts {
  readonly newThread: NewThreadDraft;
  readonly #tools: DraftTools;
  readonly #answers = new SvelteMap<string, MessageDraft>();
  /** By thread, then by message. */
  readonly #changes = new SvelteMap<string, SvelteMap<string, MessageDraft>>();

  constructor(tools: DraftTools) {
    this.#tools = tools;
    this.newThread = new NewThreadDraft(tools);
  }

  /** The answer being written in a thread. It makes one, so nothing that is drawn may call it. */
  answerIn(threadId: string): MessageDraft {
    const known = this.#answers.get(threadId);
    if (known !== undefined) {
      return known;
    }
    const draft = new MessageDraft(this.#tools);
    this.#answers.set(threadId, draft);
    return draft;
  }

  /** Begins to change a message with exactly what was typed, or goes on where the person was. */
  startChange(threadId: string, messageId: string, originalText: string): MessageDraft {
    let changes = this.#changes.get(threadId);
    if (changes === undefined) {
      changes = new SvelteMap();
      this.#changes.set(threadId, changes);
    }
    let draft = changes.get(messageId);
    if (draft === undefined) {
      draft = new MessageDraft(this.#tools, originalText);
      changes.set(messageId, draft);
    }
    return draft;
  }

  /** The new text of a message that is being changed, null for any other. */
  changeOf(threadId: string, messageId: string): MessageDraft | null {
    return this.#changes.get(threadId)?.get(messageId) ?? null;
  }

  /** Every message of a thread that is being changed. */
  changesIn(threadId: string): { messageId: string; draft: MessageDraft }[] {
    return [...(this.#changes.get(threadId) ?? [])].map(([messageId, draft]) => ({
      messageId,
      draft,
    }));
  }

  endChange(threadId: string, messageId: string): void {
    this.#changes.get(threadId)?.delete(messageId);
  }

  /** Forgets everything typed in a thread that is gone, once the person has seen that it is. */
  forgetThread(threadId: string): void {
    this.#answers.delete(threadId);
    this.#changes.delete(threadId);
  }

  /** Whether there is unsent text in a thread. */
  hasUnsentTextIn(threadId: string): boolean {
    return (
      (this.#answers.get(threadId)?.isUnsent ?? false) ||
      this.changesIn(threadId).some(({ draft }) => draft.isUnsent)
    );
  }

  /** Whether there is unsent text anywhere, for the question before the page is left. */
  get hasUnsentText(): boolean {
    return (
      this.newThread.isUnsent ||
      [...this.#answers.keys(), ...this.#changes.keys()].some((threadId) =>
        this.hasUnsentTextIn(threadId),
      )
    );
  }
}
