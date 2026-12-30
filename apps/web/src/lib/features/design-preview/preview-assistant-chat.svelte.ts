// The chat of the design preview's AI tab: it begins as one of the made-up chats and answers by itself,
// a piece at a time. Nothing leaves the page and nothing outlives a reload.
import {
  writtenAnswer,
  type AssistantAnswer,
  type AssistantChat,
  type ChatMessage,
} from "#lib/features/assistant/assistant-chat.ts";
import { fakeAnswerPieces, fakeChat, fakeProvider } from "#lib/features/assistant/fake-chats.ts";
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

const pieceMilliseconds = 250;

export type PreviewAssistantPorts = {
  diagram: Pick<PreviewDiagram, "changeCount" | "undo">;
  /** Opens the review of the preview's own changes, and tells whether they were applied. */
  reviewChanges: (onEnd: (outcome: "applied" | "closed") => void) => void;
};

export class PreviewAssistantChat implements AssistantChat {
  readonly provider = fakeProvider;
  readonly closedReason: string | null;
  readonly limitEndsAt: Date | null;
  draft = $state("");
  consent = $state<AssistantChat["consent"]>("given");
  problem = $state<string | null>(null);
  messagesLeft = $state<number | null>(null);

  readonly #ports: PreviewAssistantPorts;
  #messages = $state<ChatMessage[]>([]);
  /** The answer whose changes were applied here, and the diagram's count of changes right after. */
  #applied = $state.raw<{ answerId: string; changeCount: number } | null>(null);
  #nextNumber = 1;
  #timer: ReturnType<typeof setInterval> | null = null;

  /** What Undo all can do depends on what was changed since. */
  readonly messages: readonly ChatMessage[] = $derived.by(() =>
    this.#messages.map((message) => {
      if (
        message.author !== "assistant" ||
        message.suggestion?.state !== "applied" ||
        message.id !== this.#applied?.answerId
      ) {
        return message;
      }
      const isNewestChange = this.#ports.diagram.changeCount === this.#applied.changeCount;
      const undoProblem = isNewestChange ? null : assistantMessages.undoProblems.changedSince;
      return { ...message, suggestion: { ...message.suggestion, undoProblem } };
    }),
  );

  constructor(viewName: string, ports: PreviewAssistantPorts) {
    this.#ports = ports;
    const chat = fakeChat(viewName) ?? { messages: [] };
    this.#messages = chat.messages;
    this.draft = chat.draft ?? "";
    this.consent = chat.consent ?? "given";
    this.problem = chat.problem ?? null;
    this.messagesLeft = chat.messagesLeft ?? null;
    this.limitEndsAt = chat.limitEndsAt ?? null;
    this.closedReason = chat.closedReason ?? null;
  }

  giveConsent(): void {
    this.consent = "given";
  }

  send(): void {
    const text = this.draft;
    this.draft = "";
    this.problem = null;
    this.#ask(text);
  }

  continueAnswer(): void {
    this.#ask(assistantMessages.continueAnswer);
  }

  stop(): void {
    this.#endAnswer("stopped");
  }

  viewChanges(answerId: string): void {
    this.#ports.reviewChanges((outcome) => {
      if (outcome === "applied") {
        this.#applied = { answerId, changeCount: this.#ports.diagram.changeCount };
        this.#setSuggestionState(answerId, "applied");
      }
    });
  }

  undoChanges(answerId: string): void {
    this.#ports.diagram.undo();
    this.#applied = null;
    this.#setSuggestionState(answerId, "undone");
  }

  #ask(text: string): void {
    if (this.messagesLeft !== null) {
      this.messagesLeft -= 1;
    }
    const number = this.#nextNumber++;
    this.#messages.push(
      { id: `asked-${number}`, author: "person", text },
      {
        id: `answered-${number}`,
        author: "assistant",
        text: "",
        status: "writing",
        addedTableCount: 0,
        suggestion: null,
        leftOutReasons: [],
      },
    );
    const pieces = [...fakeAnswerPieces];
    this.#timer = setInterval(() => {
      const piece = pieces.shift();
      const answer = writtenAnswer(this.#messages);
      if (piece === undefined || answer === null) {
        this.#endAnswer("finished");
      } else {
        answer.text += piece;
      }
    }, pieceMilliseconds);
  }

  #endAnswer(status: AssistantAnswer["status"]): void {
    if (this.#timer !== null) {
      clearInterval(this.#timer);
      this.#timer = null;
    }
    const answer = writtenAnswer(this.#messages);
    if (answer !== null) {
      answer.status = status;
    }
  }

  #setSuggestionState(answerId: string, state: "applied" | "undone"): void {
    const answer = this.#messages.find((message) => message.id === answerId);
    if (answer?.author === "assistant" && answer.suggestion !== null) {
      answer.suggestion.state = state;
    }
  }
}
