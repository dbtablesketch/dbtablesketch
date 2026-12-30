// One chat with the assistant about the open diagram (AI-01, AI-03, AI-07, AI-11): what was asked, the
// answer that is written now, and how it ended. One answer at a time. Nothing is sent before the person
// sends it, and nothing is sent twice by itself.
import type { Operation } from "@dbtablesketch/core-protocol";

import { newObjectId } from "#lib/core";
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import type {
  AnswerEvent,
  AnswerFinding,
  AnswerLayout,
  AssistantQuestion,
} from "#lib/server-api/assistant-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import {
  writtenAnswer,
  type AssistantAnswer,
  type AssistantChat,
  type AssistantProvider,
  type ChatMessage,
  type SuggestionCounts,
} from "./assistant-chat.ts";

/** How long the server takes at most to notice that an answer was stopped (AI-07.5). */
const stopNoticedMilliseconds = 1000;
const millisecondsOfADay = 86_400_000;

/** The changes of an answer, which the panel only counts. */
export type AnswerChanges = {
  operations: readonly Operation[];
  /** Whether what they make still has the ids the assistant wrote, and gets its own by the review. */
  needsIds: boolean;
};

/** What the core says of changes: the operations, with the ids given if they had none, and the counts. */
export type ReviewedChanges = { operations: readonly Operation[]; counts: SuggestionCounts };

/** What an answer has beside its text, kept out of what the page draws: it can have megabytes. */
export type AnswerContents = {
  changes: AnswerChanges | null;
  findings: readonly AnswerFinding[];
  layout: AnswerLayout | null;
};

export type AssistantChatPorts = {
  /** The provider as the editor knows it. */
  provider: AssistantProvider;
  /** Reads it again after the admin changed it; null once the assistant is off. */
  readProvider: () => Promise<AssistantProvider | null>;
  /** The person's agreement, kept for their account and this host (AI-01.6). */
  hasConsent: (host: string) => boolean;
  keepConsent: (host: string) => void;
  /** Why nothing can be asked now, in words; null when it can (AI-01.5). */
  closedReason: () => string | null;
  /**
   * Waits until the server has the editor's own changes, and gives the revision it has then; null when
   * it cannot have them now (AI-06.1).
   */
  whenStored: () => Promise<number | null>;
  selectedTableIds: () => readonly string[];
  ask: (question: AssistantQuestion, signal: AbortSignal) => AsyncIterable<AnswerEvent>;
  /** Tries the changes on the open diagram; null when they do not fit it (AI-07.1). */
  reviewChanges: (changes: AnswerChanges) => Promise<ReviewedChanges | null>;
};

/** One question from when it is sent until its answer ends. */
type Asking = {
  controller: AbortController;
  answerId: string;
  /** The message to put back into the field; null for Continue, whose button is there again. */
  sentDraft: string | null;
  /** The answer that is gone on with, and its changes. */
  continued: { answerId: string; operations: readonly Operation[] } | null;
  isSent: boolean;
  /** The operations of the parts so far, for an answer that never gets to its suggestion. */
  partOperations: Operation[];
  isCutOff: boolean;
  failureCode: string | null;
};

export class AssistantChatState implements AssistantChat {
  readonly #ports: AssistantChatPorts;
  #provider = $state.raw() as AssistantProvider;
  #consent = $state<AssistantChat["consent"]>("needed");
  #messages = $state<ChatMessage[]>([]);
  #problem = $state<string | null>(null);
  #messagesLeft = $state<number | null>(null);
  #limitEndsAt = $state.raw<Date | null>(null);
  draft = $state("");
  readonly closedReason = $derived.by(() => this.#ports.closedReason());

  /** By the answer's id; only answers that have any of it. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on the page is drawn from it
  readonly #contents = new Map<string, AnswerContents>();
  #asking: Asking | null = null;
  #stopNoticedAt = 0;
  #limitTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(ports: AssistantChatPorts) {
    this.#ports = ports;
    this.#provider = ports.provider;
    this.#consent = ports.hasConsent(ports.provider.host) ? "given" : "needed";
  }

  get provider(): AssistantProvider {
    return this.#provider;
  }
  get messages(): readonly ChatMessage[] {
    return this.#messages;
  }
  get consent(): AssistantChat["consent"] {
    return this.#consent;
  }
  get problem(): string | null {
    return this.#problem;
  }
  get messagesLeft(): number | null {
    return this.#messagesLeft;
  }
  get limitEndsAt(): Date | null {
    return this.#limitEndsAt;
  }

  /** The changes, findings and layout of an answer; null when it has none of them. */
  contentsOf(answerId: string): AnswerContents | null {
    return this.#contents.get(answerId) ?? null;
  }

  giveConsent(): void {
    this.#ports.keepConsent(this.#provider.host);
    this.#consent = "given";
  }

  send(): void {
    const text = this.draft;
    if (this.#canAsk() && text.trim() !== "") {
      this.draft = "";
      void this.#ask(text, { sentDraft: text, continued: null });
    }
  }

  continueAnswer(): void {
    const answer = this.#messages.at(-1);
    if (!this.#canAsk() || answer?.author !== "assistant" || answer.status !== "cut_off") {
      return;
    }
    // The diagram has them once they are applied.
    const isApplied = answer.suggestion?.state === "applied";
    const operations = isApplied ? [] : (this.contentsOf(answer.id)?.changes?.operations ?? []);
    void this.#ask(assistantMessages.continueAnswer, {
      sentDraft: null,
      continued: { answerId: answer.id, operations },
    });
  }

  /** Ends the answer here at once. What still comes of it is dropped. */
  stop(): void {
    const asking = this.#breakOff();
    if (asking !== null) {
      this.#keepWholeParts(asking);
      this.#endAnswer(asking, "stopped");
    }
  }

  /** The person may not ask any more: the answer ends here too, and none of its changes is offered. */
  dropAnswer(): void {
    const asking = this.#breakOff();
    if (asking !== null) {
      if (this.#contents.has(asking.answerId)) {
        this.#keep(asking.answerId, { changes: null });
      }
      this.#endAnswer(asking, "failed");
    }
  }

  /** The editor leaves the diagram, or closes. */
  close(): void {
    this.dropAnswer();
    clearTimeout(this.#limitTimer);
  }

  // No answer has a suggestion while `reviewChanges` gives none, so nothing calls these two yet.
  viewChanges(): void {}
  undoChanges(): void {}

  /** Ends the question that runs, here and at the server; null when there is none. */
  #breakOff(): Asking | null {
    const asking = this.#asking;
    if (asking !== null) {
      this.#asking = null;
      asking.controller.abort();
      if (asking.isSent) {
        this.#stopNoticedAt = Date.now() + stopNoticedMilliseconds;
      }
    }
    return asking;
  }

  #canAsk(): boolean {
    return (
      this.#asking === null &&
      this.closedReason === null &&
      this.#consent === "given" &&
      this.#messagesLeft !== 0
    );
  }

  async #ask(text: string, asked: Pick<Asking, "sentDraft" | "continued">): Promise<void> {
    const asking: Asking = {
      ...asked,
      controller: new AbortController(),
      answerId: newObjectId(),
      isSent: false,
      partOperations: [],
      isCutOff: false,
      failureCode: null,
    };
    this.#asking = asking;
    this.#problem = null;
    this.#messages.push({ id: newObjectId(), author: "person", text });
    const messages = this.#messages.map((message) => ({
      author: message.author,
      text: message.text,
    }));
    this.#messages.push({
      id: asking.answerId,
      author: "assistant",
      text: "",
      status: "writing",
      addedTableCount: 0,
      suggestion: null,
      leftOutReasons: [],
    });
    const isCurrent = () => this.#asking === asking;
    try {
      const revision = await this.#ports.whenStored();
      const waitMilliseconds = this.#stopNoticedAt - Date.now();
      if (isCurrent() && waitMilliseconds > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMilliseconds));
      }
      if (!isCurrent()) {
        return;
      }
      if (revision === null) {
        this.#fail(asking, "changes_not_stored");
        return;
      }
      asking.isSent = true;
      const question: AssistantQuestion = {
        providerHost: this.#provider.host,
        revision,
        messages,
        selectedTableIds: this.#ports.selectedTableIds(),
        suggestedOperations: asking.continued?.operations ?? [],
      };
      for await (const event of this.#ports.ask(question, asking.controller.signal)) {
        if (!isCurrent()) {
          return;
        }
        this.#take(event, asking);
      }
      if (!isCurrent()) {
        return;
      }
      if (asking.failureCode === null) {
        this.#asking = null;
        this.#endAnswer(asking, asking.isCutOff ? "cut_off" : "finished");
      } else {
        this.#fail(asking, asking.failureCode);
      }
    } catch (error) {
      if (isCurrent()) {
        this.#failWith(asking, error);
      }
    }
  }

  #take(event: AnswerEvent, asking: Asking): void {
    const answer = writtenAnswer(this.#messages);
    if (answer === null) {
      return;
    }
    const { answerId } = asking;
    switch (event.type) {
      case "text":
        answer.text += event.text;
        break;
      case "part":
        // One by one: a part can have more than a call takes as its arguments.
        for (const operation of event.operations) {
          asking.partOperations.push(operation);
        }
        answer.addedTableCount = event.addedTableCount;
        break;
      case "findings": {
        const earlierFindings = this.contentsOf(answerId)?.findings ?? [];
        this.#keep(answerId, { findings: [...earlierFindings, ...event.findings] });
        break;
      }
      case "layout":
        this.#keep(answerId, { layout: event.layout });
        break;
      case "suggestion":
        answer.addedTableCount = event.addedTableCount;
        this.#keep(answerId, { changes: { operations: event.operations, needsIds: false } });
        break;
      case "left_out":
        answer.leftOutReasons = event.reasons;
        break;
      case "cut_off":
        asking.isCutOff = true;
        break;
      case "failed":
        asking.failureCode = event.code;
        break;
      case "ended":
        this.#setMessagesLeft(event.messagesLeft, nextMidnightUtc());
        break;
    }
  }

  #keep(answerId: string, contents: Partial<AnswerContents>): void {
    const kept = this.contentsOf(answerId) ?? { changes: null, findings: [], layout: null };
    this.#contents.set(answerId, { ...kept, ...contents });
  }

  /** Makes the suggestion of an answer that ended before the server could: of its whole parts only. */
  #keepWholeParts({ answerId, partOperations, continued }: Asking): void {
    if (partOperations.length > 0 && !this.contentsOf(answerId)?.changes) {
      const operations = [...(continued?.operations ?? []), ...partOperations];
      this.#keep(answerId, { changes: { operations, needsIds: true } });
    }
  }

  #endAnswer(asking: Asking, status: Exclude<AssistantAnswer["status"], "writing">): void {
    const answer = writtenAnswer(this.#messages);
    if (answer !== null) {
      answer.status = status;
      void this.#countChanges(asking);
    }
  }

  /** Has the core count what the answer would change, which then takes the place of what it goes on from. */
  async #countChanges({ answerId, continued }: Asking): Promise<void> {
    const changes = this.contentsOf(answerId)?.changes;
    if (!changes) {
      return;
    }
    const reviewed = await this.#ports.reviewChanges(changes).catch(() => null);
    const answer = this.#answerWithId(answerId);
    if (reviewed === null || answer === null) {
      return;
    }
    this.#keep(answerId, { changes: { operations: reviewed.operations, needsIds: false } });
    answer.suggestion = { counts: reviewed.counts, state: "open", undoProblem: null };
    const earlierAnswer = continued === null ? null : this.#answerWithId(continued.answerId);
    if (earlierAnswer !== null && earlierAnswer.suggestion?.state !== "applied") {
      earlierAnswer.suggestion = null;
      this.#keep(earlierAnswer.id, { changes: null });
    }
  }

  #answerWithId(answerId: string): AssistantAnswer | null {
    const answer = this.#messages.find((message) => message.id === answerId);
    return answer?.author === "assistant" ? answer : null;
  }

  #failWith(asking: Asking, error: unknown): void {
    const { code, fields, retryAfterSeconds } =
      error instanceof AuthRequestError
        ? error
        : { code: "unknown", fields: {}, retryAfterSeconds: null };
    // What the server said last goes before the connection that broke after it.
    if (asking.failureCode === null) {
      this.#keepWholeParts(asking);
    }
    if (code === "assistant_limit_reached" && retryAfterSeconds !== null) {
      // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never changed
      this.#setMessagesLeft(0, new Date(Date.now() + retryAfterSeconds * 1000));
    }
    const fieldCode = Object.values(fields)[0]?.code;
    this.#fail(asking, asking.failureCode ?? fieldCode ?? code);
  }

  /** Puts the message back into the field (AI-11.4). An answer of which something came stays. */
  #fail(asking: Asking, code: string): void {
    this.#asking = null;
    const answer = writtenAnswer(this.#messages);
    const hasContents = this.#contents.has(asking.answerId);
    if (hasContents || (answer !== null && (answer.text || answer.leftOutReasons.length > 0))) {
      this.#endAnswer(asking, "failed");
    } else {
      this.#messages.splice(-2);
    }
    if (asking.sentDraft !== null) {
      // The person can have typed the next message meanwhile.
      this.draft = [asking.sentDraft, this.draft].filter((text) => text.trim() !== "").join("\n\n");
    }
    if (code === "provider_changed") {
      void this.#askForConsentAgain();
    } else if (code === "assistant_limit_reached") {
      // The field says it, with the time when it ends.
      this.#setMessagesLeft(0, this.#limitEndsAt ?? nextMidnightUtc());
    } else {
      this.#problem = problemText(code);
    }
  }

  /**
   * Nothing goes to another host than the one the person agreed to. The notice comes with the new host
   * only: until then the server refuses whatever is sent to the old one.
   */
  async #askForConsentAgain(): Promise<void> {
    const provider = await this.#ports.readProvider().catch(() => undefined);
    if (provider) {
      this.#provider = provider;
      this.#consent = "provider_changed";
    } else {
      this.#problem = problemText(provider === null ? "not_found" : "unreachable");
    }
  }

  #setMessagesLeft(messagesLeft: number | null, limitEndsAt: Date): void {
    clearTimeout(this.#limitTimer);
    this.#messagesLeft = messagesLeft;
    this.#limitEndsAt = messagesLeft === 0 ? limitEndsAt : null;
    if (messagesLeft === 0) {
      this.#limitTimer = setTimeout(() => {
        // How many there are today is told with the next answer.
        this.#messagesLeft = null;
        this.#limitEndsAt = null;
      }, limitEndsAt.getTime() - Date.now());
    }
  }
}

/** When a new day of messages begins (AI-11.6). */
function nextMidnightUtc(): Date {
  return new Date((Math.floor(Date.now() / millisecondsOfADay) + 1) * millisecondsOfADay);
}

/** What to do and who can, by the code of the failure (AI-11.3). */
export function problemText(code: string): string {
  const texts: Record<string, string> = {
    ...assistantMessages.problems,
    ...assistantMessages.refusals,
  };
  return Object.hasOwn(texts, code) ? texts[code]! : assistantMessages.unknownProblem;
}
