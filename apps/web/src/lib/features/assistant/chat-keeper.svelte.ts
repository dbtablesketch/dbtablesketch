// Keeps an open chat in the browser's storage (AI-09): a short time after each change, at once when the
// page is hidden, and one write after the other. Without storage the chat goes on and says so (AI-09.5).
import type { ChatEvent, KeptChat } from "#lib/storage/assistant-chats.ts";

/** How long changes are gathered: an answer that is written changes with every piece. */
export const keepingDelayMilliseconds = 500;

/** Where one chat is kept. */
export type ChatPlace = {
  read: () => Promise<KeptChat | null>;
  write: (chat: KeptChat, options: { isTold: boolean }) => Promise<void>;
  remove: (options: { isTold: boolean }) => Promise<void>;
  /** Tells what other tabs do with it, and gives what stops it. */
  follow: (listener: (event: ChatEvent) => void) => () => void;
};

export class ChatKeeper {
  /** Whether the last read or write failed, so the chat is gone when the tab is closed. */
  hasFailed = $state(false);

  readonly #place: ChatPlace;
  readonly #readChat: () => { chat: KeptChat; isAnswering: boolean };
  readonly #stopFollowing: () => void;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #work: Promise<unknown> = Promise.resolve();
  #writeCount = 0;
  #isClosed = false;

  constructor(
    place: ChatPlace,
    readChat: () => { chat: KeptChat; isAnswering: boolean },
    onEvent: (event: ChatEvent) => void,
  ) {
    this.#place = place;
    this.#readChat = readChat;
    const stopFollowingPlace = place.follow(onEvent);
    const page = globalThis.document;
    page?.addEventListener("visibilitychange", this.#keepWhenHidden);
    this.#stopFollowing = () => {
      stopFollowingPlace();
      page?.removeEventListener("visibilitychange", this.#keepWhenHidden);
    };
  }

  /** Whether there is a change that is not stored yet. */
  get isPending(): boolean {
    return this.#timer !== null || this.#writeCount > 0;
  }

  /** Null when there is none, or when it cannot be read. */
  async read(): Promise<KeptChat | null> {
    let chat: KeptChat | null = null;
    await this.#run(async () => {
      chat = await this.#place.read();
    });
    return chat;
  }

  /** The chat changed. The first change waits for those that come soon after it, and no longer. */
  noteChange(): void {
    if (!this.#isClosed) {
      this.#timer ??= setTimeout(() => this.keepNow(), keepingDelayMilliseconds);
    }
  }

  /** Stores a change that waits. */
  keepNow(): void {
    if (this.#timer === null) {
      return;
    }
    this.#cancelTimer();
    // As it is now: what comes later is the next write.
    const { chat, isAnswering } = this.#readChat();
    this.#writeCount += 1;
    const store = () =>
      chat.messages.length === 0
        ? this.#place.remove({ isTold: false })
        : // Another tab has no use for a part of an answer, which it could not go on with.
          this.#place.write(chat, { isTold: !isAnswering });
    void this.#run(store).finally(() => {
      this.#writeCount -= 1;
    });
  }

  /** Deletes the chat, after the writes that are on their way, and tells the other tabs. */
  remove(): void {
    this.#cancelTimer();
    void this.#run(() => this.#place.remove({ isTold: true }));
  }

  /** The chat was deleted somewhere else: a write on its way must not bring it back. */
  dropWrites(): void {
    this.#cancelTimer();
    if (this.#writeCount > 0) {
      void this.#run(() => this.#place.remove({ isTold: false }));
    }
  }

  close(): void {
    this.keepNow();
    // A newer editor of the diagram can have the chat from here on.
    this.#isClosed = true;
    this.#stopFollowing();
  }

  readonly #keepWhenHidden = () => {
    if (document.visibilityState === "hidden") {
      this.keepNow();
    }
  };

  #cancelTimer(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  #run(step: () => Promise<void>): Promise<void> {
    const done = this.#work.then(step).then(
      () => {
        this.hasFailed = false;
      },
      () => {
        this.hasFailed = true;
      },
    );
    this.#work = done;
    return done;
  }
}
