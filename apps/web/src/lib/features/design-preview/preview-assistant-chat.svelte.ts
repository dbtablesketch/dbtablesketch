// The chat of the design preview's AI tab: it begins as one of the made-up chats and answers by itself,
// a piece at a time. Nothing leaves the page and nothing outlives a reload.
import {
  isNewChatCommand,
  writtenAnswer,
  type AssistantAnswer,
  type AssistantChat,
  type AssistantFinding,
  type ChatMessage,
  type FindingChanges,
  type FindingPlace,
  type QuickMessage,
} from "#lib/features/assistant/assistant-chat.ts";
import {
  fakeAnswerPieces,
  fakeChat,
  fakeFindingOperations,
  fakeProvider,
} from "#lib/features/assistant/fake-chats.ts";
import { tablesWithFindings } from "#lib/features/assistant/finding-badges.ts";
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

const pieceMilliseconds = 250;

export type PreviewAssistantPorts = {
  diagram: PreviewDiagram;
  /** A core of its own, which tries the change of a finding on the diagram. */
  startSession: () => Promise<CoreSession>;
  gridStep: () => number | null;
  /** Opens the review of the preview's own changes, and tells whether they were applied. */
  reviewChanges: (onEnd: (outcome: "applied" | "closed") => void) => void;
};

export class PreviewAssistantChat implements AssistantChat {
  readonly provider = fakeProvider;
  readonly closedReason: string | null;
  readonly limitEndsAt: Date | null;
  readonly isNotKept: boolean;
  unseenMessageCount = $state(0);
  draft = $state("");
  consent = $state<AssistantChat["consent"]>("given");
  problem = $state<string | null>(null);
  messagesLeft = $state<number | null>(null);

  readonly #ports: PreviewAssistantPorts;
  #messages = $state<ChatMessage[]>([]);
  /** The answer whose changes were applied here, and the undo step they are. */
  #applied = $state.raw<{ answerId: string; step: number } | null>(null);
  #nextNumber = 1;
  #timer: ReturnType<typeof setInterval> | null = null;

  /** Whether its changes are there, and what Undo all can do, is what the diagram's history says. */
  readonly messages: readonly ChatMessage[] = $derived.by(() =>
    this.#messages.map((message) => {
      if (
        message.author !== "assistant" ||
        message.suggestion === null ||
        message.id !== this.#applied?.answerId
      ) {
        return message;
      }
      const { undoSteps } = this.#ports.diagram;
      const { step } = this.#applied;
      const state = undoSteps.includes(step) ? "applied" : "undone";
      const undoProblem =
        undoSteps.at(-1) === step ? null : assistantMessages.undoProblems.changedSince;
      return { ...message, suggestion: { ...message.suggestion, state, undoProblem } };
    }),
  );

  readonly tablesWithFindings = $derived.by(() => tablesWithFindings(this.#messages));

  constructor(viewName: string, ports: PreviewAssistantPorts) {
    this.#ports = ports;
    const chat = fakeChat(viewName) ?? { messages: [] };
    this.#messages = chat.messages;
    this.draft = chat.draft ?? "";
    this.consent = chat.consent ?? "given";
    this.problem = chat.problem ?? null;
    this.messagesLeft = chat.messagesLeft ?? null;
    this.limitEndsAt = chat.limitEndsAt ?? null;
    this.unseenMessageCount = chat.unseenMessageCount ?? 0;
    this.isNotKept = chat.isNotKept ?? false;
    this.closedReason = chat.closedReason ?? null;
  }

  giveConsent(): void {
    this.consent = "given";
  }

  send(): void {
    const text = this.draft;
    this.draft = "";
    this.problem = null;
    if (isNewChatCommand(text)) {
      this.startNewChat();
    } else {
      this.#ask(text);
    }
  }

  sendQuickMessage({ text }: QuickMessage): void {
    this.problem = null;
    this.#ask(text);
  }

  prepareQuickMessage({ text }: QuickMessage): void {
    if (this.draft.trim() === "") {
      this.draft = text;
    }
  }

  startNewChat(): void {
    this.#endAnswer("stopped");
    this.#messages = [];
    this.#applied = null;
    this.unseenMessageCount = 0;
    this.problem = null;
  }

  continueAnswer(): void {
    this.#ask(assistantMessages.continueAnswer);
  }

  askAgain(): void {
    this.#messages.pop();
    this.#answer();
  }

  stop(): void {
    this.#endAnswer("stopped");
  }

  viewChanges(answerId: string): Promise<void> {
    return new Promise((resolve) =>
      this.#ports.reviewChanges((outcome) => {
        const step = this.#ports.diagram.undoSteps.at(-1);
        if (outcome === "applied" && step !== undefined) {
          this.#applied = { answerId, step };
        }
        resolve();
      }),
    );
  }

  undoChanges(answerId: string): void {
    const { diagram } = this.#ports;
    if (this.#applied?.answerId === answerId && diagram.undoSteps.at(-1) === this.#applied.step) {
      diagram.undo();
    }
  }

  async readFindingChanges({ position }: FindingPlace): Promise<FindingChanges> {
    const { diagram, startSession, gridStep } = this.#ports;
    const [{ reviewPreviewChanges }, { reviewedChanges }] = await Promise.all([
      import("./preview-changes.ts"),
      import("#lib/features/change-review/reviewed-changes.ts"),
    ]);
    const patch = {
      operations: [...(fakeFindingOperations[position % fakeFindingOperations.length] ?? [])],
      givesIds: false,
    };
    try {
      const reviewed = await reviewPreviewChanges(diagram, patch, startSession, gridStep());
      return { changes: await reviewedChanges(reviewed) };
    } catch (error) {
      return { problem: error instanceof Error ? error.message : String(error) };
    }
  }

  dismissFinding({ answerId, position }: FindingPlace): void {
    const finding = this.#findingsOf(answerId)[position];
    if (finding) {
      finding.isDismissed = true;
    }
  }

  showDismissedFindings(answerId: string): void {
    for (const finding of this.#findingsOf(answerId)) {
      finding.isDismissed = false;
    }
  }

  #findingsOf(answerId: string): AssistantFinding[] {
    const answer = this.#messages.find(({ id }) => id === answerId);
    return answer?.author === "assistant" ? (answer.findings ?? []) : [];
  }

  #ask(text: string): void {
    this.#messages.push({ id: `asked-${this.#nextNumber}`, author: "person", text });
    this.#answer();
  }

  #answer(): void {
    if (this.messagesLeft !== null) {
      this.messagesLeft -= 1;
    }
    const number = this.#nextNumber++;
    this.#messages.push({
      id: `answered-${number}`,
      author: "assistant",
      text: "",
      status: "writing",
      addedTableCount: 0,
      suggestion: null,
      leftOutReasons: [],
    });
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
}
