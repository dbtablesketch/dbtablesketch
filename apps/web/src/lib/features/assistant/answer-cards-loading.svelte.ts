// Loads the cards of the answers once for the whole page, so that a panel in which nobody was offered
// anything yet comes sooner (AI-01.7).
import type { ChatMessage } from "./assistant-chat.ts";

type AnswerCards = typeof import("./answer-cards.ts");

class AnswerCardsLoading {
  /** Null until they are loaded. */
  loaded = $state.raw<AnswerCards | null>(null);
  hasFailed = $state(false);
  #loading: Promise<void> | null = null;

  /** Never rejects; after a failure the next call tries again. */
  load(): Promise<void> {
    if (this.loaded !== null) {
      return Promise.resolve();
    }
    this.#loading ??= this.#loadOnce().finally(() => (this.#loading = null));
    return this.#loading;
  }

  async #loadOnce(): Promise<void> {
    try {
      this.loaded = await import("./answer-cards.ts");
      this.hasFailed = false;
    } catch {
      this.hasFailed = true;
    }
  }
}

export const answerCards = new AnswerCardsLoading();

/** Whether a message has a card, or is about to: parts of a suggestion come before it. */
export function needsAnswerCards(message: ChatMessage): boolean {
  return (
    message.author === "assistant" &&
    (message.suggestion !== null ||
      message.layout !== undefined ||
      message.addedTableCount > 0 ||
      (message.findings?.length ?? 0) > 0)
  );
}
