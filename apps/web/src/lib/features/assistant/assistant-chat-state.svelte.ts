// One chat with the assistant about the open diagram (AI-01, AI-03, AI-07, AI-11): what was asked, the
// answer that is written now, and how it ended. One answer at a time. Nothing is sent before the person
// sends it, and nothing is sent twice by itself.
import type { Operation } from "@dbtablesketch/core-protocol";

import { newObjectId } from "#lib/core";
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import type { ChatEvent, KeptChat, KeptContents } from "#lib/storage/assistant-chats.ts";
import type {
  AnswerEvent,
  AnswerFinding,
  AnswerLayout,
  AssistantQuestion,
} from "#lib/server-api/assistant-client.ts";
import type { ChangeEffects } from "#lib/features/change-review/change-effects.ts";
import type { AppliedAtOnce } from "#lib/features/change-review/change-review-state.svelte.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import { nextTask } from "#lib/state/next-task.ts";

import {
  AppliedSuggestions,
  type AppliedChanges,
  type UndoHistory,
} from "./applied-suggestions.ts";
import {
  isNewChatCommand,
  writtenAnswer,
  type ArrangedObjects,
  type ArrangeOutcome,
  type AssistantAnswer,
  type AssistantChat,
  type AssistantFinding,
  type AssistantProvider,
  type AssistantSuggestion,
  type ChatMessage,
  type FindingCheck,
  type FindingPlace,
  type ListedChanges,
  type PersonMessage,
  type QuickMessage,
  type SuggestionCounts,
} from "./assistant-chat.ts";
import { ChatKeeper, type ChatPlace } from "./chat-keeper.svelte.ts";
import { firstSentIndex, mostKeptMessages } from "./chat-window.ts";
import { findingCards, tablesWithFindings } from "./finding-badges.ts";
import { FindingChecks } from "./finding-checks.svelte.ts";
import type { RunChanges } from "./findings-together.ts";
import { withoutPlaces } from "./without-places.ts";

/** How long the server takes at most to notice that an answer was stopped (AI-07.5). */
const stopNoticedMilliseconds = 1000;
/** After so long the page gets its turn, also while more events of the answer are there already. */
const readingMilliseconds = 10;
const millisecondsOfADay = 86_400_000;

/** The changes of an answer, which the panel only counts. */
export type AnswerChanges = {
  operations: readonly Operation[];
  /** Whether what they make still has the ids the assistant wrote, and gets its own by the review. */
  needsIds: boolean;
  /**
   * The names that objects in them had when the question was asked, by their ids: one that was deleted
   * since is still called by its name.
   */
  names: Readonly<Record<string, string>>;
};

/**
 * What the core says of changes: the operations, with the ids given if they had none, the counts and
 * what gets lost, or why they do not fit the diagram, in words.
 */
export type ReviewedChanges =
  | { operations: readonly Operation[]; counts: SuggestionCounts; effects?: ChangeEffects }
  | { problem: string };

/** Gives the names of the objects in changes, as a diagram had them. */
export type NamesInChanges = (operations: readonly Operation[]) => Record<string, string>;

/** What an answer has beside its text, kept out of what the page draws: it can have megabytes. */
export type AnswerContents = {
  changes: AnswerChanges | null;
  findings: readonly StoredFinding[];
  /** The names of the objects in the findings' changes, as `AnswerChanges` has them. */
  findingNames?: AnswerChanges["names"];
  layout: AnswerLayout | null;
};

/** `isChangeLost`: its change was too large for the browser's storage. */
export type StoredFinding = AnswerFinding & { isChangeLost?: boolean };

export type AssistantChatPorts = {
  /** The provider as the editor knows it. */
  provider: AssistantProvider;
  /** The messages left today when the editor was opened; null when there is no limit (AI-11.6). */
  messagesLeft: number | null;
  /** Reads it again after the admin changed it; null once the assistant is off. */
  readProvider: () => Promise<AssistantProvider | null>;
  /** The person's agreement, kept for their account, this host and whose key it is (AI-01.6, AI-13.4). */
  hasConsent: (provider: AssistantProvider) => boolean;
  keepConsent: (provider: AssistantProvider) => void;
  /** Why nothing can be asked now, in words; null when it can (AI-01.5). */
  closedReason: () => string | null;
  /**
   * Waits until the server has the editor's own changes, and gives the revision it has then; null when
   * it cannot have them now (AI-06.1).
   */
  whenStored: () => Promise<number | null>;
  selectedTableIds: () => readonly string[];
  ask: (question: AssistantQuestion, signal: AbortSignal) => AsyncIterable<AnswerEvent>;
  /** Reads the names of the open diagram's objects, for later. */
  readNames: () => Promise<NamesInChanges>;
  /** Tries the changes on the open diagram, which stays as it is (AI-07.1). */
  reviewChanges: (changes: AnswerChanges) => Promise<ReviewedChanges>;
  /**
   * The same for one finding, or that the diagram has its changes already (AI-04.5). With `isListed` each
   * change is there as the review lists it (AI-04.2).
   */
  checkFinding: (changes: AnswerChanges, isListed: boolean) => Promise<FindingCheck>;
  /** Only whether the changes run on the open diagram, and which of them does not. */
  runChanges: RunChanges;
  /** Applies what a card lists as one undo step, or nothing (AI-04.4). */
  applyListed: (listed: ListedChanges) => Promise<AppliedAtOnce>;
  /**
   * Shows the changes on the diagram as it is now, where the person applies them or not (AI-07.2). Gives
   * what was applied, null when nothing was. The review closes when the signal ends.
   */
  showChanges: (changes: AnswerChanges, signal: AbortSignal) => Promise<AppliedChanges | null>;
  /** Calls the listener after every change of the open diagram, and gives what stops it. */
  followDiagram: (listener: () => void) => () => void;
  /** Arranges tables as one undo step of this name; false when nothing of them can move (AI-06.7). */
  arrange: (objects: ArrangedObjects, undoLabel: string) => Promise<boolean>;
  undoHistory: UndoHistory;
  /** Where the browser keeps this chat (AI-09.1). */
  chatPlace: ChatPlace;
};

const noContents: AnswerContents = { changes: null, findings: [], layout: null };

/** What a person sends, before it is a message of the chat. */
type WrittenMessage = Omit<PersonMessage, "id" | "author">;

/** The answer that another one goes on from, and its changes that the other one has too. */
export type ContinuedAnswer = { answerId: string; changes: AnswerChanges | null };

/** One question from when it is sent until its answer ends. */
type Asking = {
  controller: AbortController;
  answerId: string;
  /** The message to put back into the field; null for Continue and Ask again, which are there again. */
  sentDraft: string | null;
  continued: ContinuedAnswer | null;
  /** The answer that this one takes the place of; it is back when nothing of this one comes (AI-07.6). */
  replaced: AssistantAnswer | null;
  /** The names of the diagram that the question is about; null when they could not be read. */
  readingNames: Promise<NamesInChanges | null>;
  isSent: boolean;
  /** The operations of the parts so far, for an answer that never gets to its suggestion. */
  partOperations: Operation[];
  /** What the storage has of them, made anew only when more came. */
  storedParts: { count: number; contents: AnswerContents } | null;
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
  readonly unseenMessageCount = $derived.by(() => {
    const isWriting = writtenAnswer(this.#messages) !== null;
    return firstSentIndex(isWriting ? this.#messages.slice(0, -1) : this.#messages);
  });
  /** What has a badge on the canvas (AI-04.2). */
  readonly tablesWithFindings = $derived.by(() =>
    tablesWithFindings(this.#messages, (place) => this.findingCheckOf(place)?.state === "done"),
  );

  /** By the answer's id; only answers that have any of it. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on the page is drawn from it
  readonly #contents = new Map<string, AnswerContents>();
  /** What each answer goes on from, by the id of the later one. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on the page is drawn from it
  readonly #continued = new Map<string, ContinuedAnswer>();
  readonly #applied: AppliedSuggestions;
  readonly #keeper: ChatKeeper;
  readonly #findingChecks: FindingChecks;
  #asking: Asking | null = null;
  /** The review that is open, or about to be: of an answer's suggestion, or of findings without an id. */
  #viewing: { answerId: string | null; controller: AbortController } | null = null;
  #isApplyingFinding = false;
  #isCountingAgain = false;
  #stopNoticedAt = 0;
  /** The message of a quick action that is in the field. */
  #messageInField: WrittenMessage | null = null;
  #limitTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(ports: AssistantChatPorts) {
    this.#ports = ports;
    this.#provider = ports.provider;
    this.#consent = ports.hasConsent(ports.provider) ? "given" : "needed";
    this.#setMessagesLeft(ports.messagesLeft, nextMidnightUtc());
    this.#applied = new AppliedSuggestions(ports.undoHistory, (answerId, stepState, counts) => {
      const suggestion = this.#answerWithId(answerId)?.suggestion;
      if (suggestion) {
        Object.assign(suggestion, stepState);
        if (stepState.state === "applied") {
          Object.assign(suggestion, { counts, problem: null });
        }
        this.#settleViewProblems();
        this.#keeper.noteChange();
      }
    });
    this.#findingChecks = new FindingChecks({
      places: () => this.#checkedFindings(),
      changesOf: (place) => this.#changesOfFinding(place),
      check: (changes, isListed) =>
        ports
          .checkFinding(changes, isListed)
          .catch(() => ({ state: "unfit", problem: assistantMessages.findings.notRead })),
      followDiagram: ports.followDiagram,
    });
    this.#keeper = new ChatKeeper(
      ports.chatPlace,
      () => ({ chat: this.#chatToKeep(), isAnswering: this.#asking !== null }),
      (event) => void this.#followOtherTab(event),
    );
  }

  /** Takes up the chat that the browser has. To be called once, before anything is asked. */
  async open(): Promise<void> {
    const kept = await this.#keeper.read();
    if (kept !== null) {
      this.#takeUp(kept, assistantMessages.undoProblems.historyGone);
    }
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
  get isNotKept(): boolean {
    return this.#keeper.hasFailed;
  }

  /** The changes, findings and layout of an answer; null when it has none of them. */
  contentsOf(answerId: string): AnswerContents | null {
    return this.#contents.get(answerId) ?? null;
  }

  giveConsent(): void {
    this.#ports.keepConsent(this.#provider);
    this.#consent = "given";
  }

  send(): void {
    const text = this.draft;
    if (isNewChatCommand(text)) {
      this.draft = "";
      this.startNewChat();
    } else if (this.#canAsk() && text.trim() !== "") {
      this.draft = "";
      const inField = this.#messageInField;
      this.#messageInField = null;
      this.#sendMessage(inField?.text === text ? inField : { text });
    }
  }

  sendQuickMessage(message: QuickMessage): void {
    if (this.#canAsk()) {
      this.#sendMessage(message);
    }
  }

  prepareQuickMessage(message: QuickMessage): void {
    if (this.draft.trim() === "") {
      this.draft = message.text;
      this.#messageInField = message;
    }
  }

  #sendMessage(message: WrittenMessage): void {
    this.#messages.push({ ...message, id: newObjectId(), author: "person" });
    void this.#ask({ sentDraft: message.text, continued: null, replaced: null });
  }

  startNewChat(): void {
    this.#empty();
    this.#keeper.remove();
  }

  continueAnswer(): void {
    const answer = this.#messages.at(-1);
    if (!this.#canAsk() || answer?.author !== "assistant" || answer.status !== "cut_off") {
      return;
    }
    if (this.#viewing !== null) {
      // The review opens in a moment, and could apply what the new answer has once more.
      return;
    }
    // The diagram has them once they are applied.
    const isApplied = answer.suggestion?.state === "applied";
    const changes = isApplied ? null : (this.contentsOf(answer.id)?.changes ?? null);
    const text = assistantMessages.continueAnswer;
    this.#messages.push({ id: newObjectId(), author: "person", text });
    void this.#ask({
      sentDraft: null,
      continued: { answerId: answer.id, changes },
      replaced: null,
    });
  }

  askAgain(): void {
    const [question, answer] = this.#messages.slice(-2);
    if (
      !this.#canAsk() ||
      this.#viewing !== null ||
      question?.author !== "person" ||
      answer?.author !== "assistant" ||
      answer.suggestion?.state === "applied"
    ) {
      return;
    }
    const earlier = this.#continued.get(answer.id) ?? null;
    const isEarlierApplied =
      earlier !== null && this.#answerWithId(earlier.answerId)?.suggestion?.state === "applied";
    const continued =
      earlier !== null && isEarlierApplied ? { ...earlier, changes: null } : earlier;
    this.#messages.pop();
    void this.#ask({ sentDraft: null, continued, replaced: answer });
    if (continued !== null && continued.changes !== null) {
      // It is offered again if the new answer brings nothing in its place.
      this.#keep(continued.answerId, { changes: continued.changes });
      void this.#count(continued.answerId);
    }
  }

  /** Ends the answer here at once. What still comes of it is dropped. */
  stop(): void {
    const asking = this.#breakOff();
    if (asking !== null) {
      this.#keepWholeParts(asking);
      if (!this.#putReplacedBack(asking)) {
        this.#endAnswer(asking, "stopped");
      }
    }
  }

  /**
   * The person may not ask any more: the answer ends here too, none of its changes is offered, and a
   * review that is open closes.
   */
  dropAnswer(): void {
    this.#viewing?.controller.abort();
    const asking = this.#breakOff();
    if (asking !== null) {
      if (this.#contents.has(asking.answerId)) {
        this.#keep(asking.answerId, { changes: null });
      }
      if (!this.#putReplacedBack(asking)) {
        this.#endAnswer(asking, "failed");
      }
    }
  }

  /** The editor leaves the diagram, or closes. */
  close(): void {
    this.dropAnswer();
    this.#keeper.close();
    this.#applied.close();
    clearTimeout(this.#limitTimer);
  }

  async viewChanges(answerId: string): Promise<void> {
    const suggestion = this.#answerWithId(answerId)?.suggestion;
    const changes = this.contentsOf(answerId)?.changes;
    if (
      this.#viewing === null &&
      changes &&
      suggestion &&
      suggestion.state !== "applied" &&
      this.#viewProblemOf(answerId) === null
    ) {
      await this.#view(answerId, changes);
    }
  }

  undoChanges(answerId: string): Promise<void> {
    return this.#applied.undo(answerId);
  }

  findingCheckOf(place: FindingPlace): FindingCheck | null {
    return this.#findingChecks.checkOf(place);
  }

  followFindings(): () => void {
    return this.#findingChecks.follow();
  }

  listFindingChanges(place: FindingPlace): () => void {
    return this.#findingChecks.list(place);
  }

  async applyFinding(place: FindingPlace): Promise<string | null> {
    const check = this.findingCheckOf(place);
    if (
      this.#isApplyingFinding ||
      this.#viewing !== null ||
      check?.state !== "open" ||
      check.listed === null
    ) {
      return null;
    }
    this.#isApplyingFinding = true;
    try {
      const applied = await this.#ports
        .applyListed(check.listed)
        .catch(() => ({ problem: assistantMessages.findings.notApplied, isOutdated: false }));
      // The card says at once that it is done, or lists what the change does by now.
      await this.#findingChecks.check(place);
      if ("undoStep" in applied) {
        return null;
      }
      if (!applied.isOutdated) {
        return applied.problem;
      }
      // Else the card says why by now.
      const isStillOpen = this.findingCheckOf(place)?.state === "open";
      return isStillOpen ? assistantMessages.findings.diagramChanged : null;
    } finally {
      this.#isApplyingFinding = false;
    }
  }

  async reviewFindings(answerId: string, positions: readonly number[]): Promise<string | null> {
    if (this.#viewing !== null || this.#isApplyingFinding) {
      return null;
    }
    const places = positions.toSorted((a, b) => a - b).map((position) => ({ answerId, position }));
    const findings = places.flatMap((place) => {
      const changes = this.#changesOfFinding(place);
      const title = this.#answerWithId(answerId)?.findings?.[place.position]?.title;
      return changes === null || title === undefined ? [] : [{ title, changes }];
    });
    if (findings.length === 0) {
      return null;
    }
    const controller = new AbortController();
    this.#viewing = { answerId: null, controller };
    try {
      const { changesTogether, whyNotTogether } = await import("./findings-together.ts");
      const reason = await whyNotTogether(findings, this.#ports.runChanges);
      if (reason === null && !controller.signal.aborted) {
        await this.#ports.showChanges(changesTogether(findings), controller.signal);
      }
      return reason;
    } catch {
      return assistantMessages.findings.notReviewed;
    } finally {
      this.#viewing = null;
      this.#findingChecks.noteChange();
    }
  }

  /** The findings that can have Apply, in the order of the chat. */
  #checkedFindings(): FindingPlace[] {
    return this.#messages.flatMap((message) =>
      message.author === "assistant"
        ? (message.findings ?? []).flatMap(({ hasChange, isDismissed }, position) =>
            hasChange && !isDismissed ? [{ answerId: message.id, position }] : [],
          )
        : [],
    );
  }

  #changesOfFinding({ answerId, position }: FindingPlace): AnswerChanges | null {
    const contents = this.contentsOf(answerId);
    const finding = contents?.findings[position];
    const isOffered = this.#answerWithId(answerId)?.findings?.[position]?.hasChange ?? false;
    return finding?.operations === undefined || !isOffered
      ? null
      : {
          operations: withoutPlaces(finding.operations),
          needsIds: false,
          names: contents?.findingNames ?? {},
        };
  }

  dismissFinding({ answerId, position }: FindingPlace): void {
    const finding = this.#answerWithId(answerId)?.findings?.[position];
    if (finding) {
      finding.isDismissed = true;
      this.#keeper.noteChange();
    }
  }

  showDismissedFindings(answerId: string): void {
    for (const finding of this.#answerWithId(answerId)?.findings ?? []) {
      finding.isDismissed = false;
    }
    this.#keeper.noteChange();
    this.#findingChecks.noteChange();
  }

  async arrangeTables(objects: ArrangedObjects): Promise<ArrangeOutcome> {
    try {
      const isMoved = await this.#ports.arrange(objects, assistantMessages.arranging.undoLabel);
      return isMoved ? "arranged" : "nothing_moves";
    } catch {
      return "failed";
    }
  }

  /** Counts what is offered again, since the diagram may be another one by now. */
  async countAgain(): Promise<void> {
    if (this.#isCountingAgain) {
      return;
    }
    this.#isCountingAgain = true;
    try {
      for (const message of [...this.#messages]) {
        const suggestion = message.author === "assistant" ? message.suggestion : null;
        if (suggestion !== null && suggestion.state !== "applied") {
          await this.#count(message.id);
        }
      }
    } finally {
      this.#isCountingAgain = false;
    }
  }

  async #view(answerId: string, changes: AnswerChanges): Promise<void> {
    const viewing = new AbortController();
    this.#viewing = { answerId, controller: viewing };
    const applied = await this.#ports
      .showChanges(changes, viewing.signal)
      .catch(() => null)
      .finally(() => (this.#viewing = null));
    if (applied === null) {
      // The line says what the review said last.
      await this.#count(answerId);
    } else {
      this.#applied.add(answerId, applied);
    }
  }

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

  /** Asks for an answer to the last message. */
  async #ask(asked: Pick<Asking, "sentDraft" | "continued" | "replaced">): Promise<void> {
    const asking: Asking = {
      ...asked,
      controller: new AbortController(),
      answerId: newObjectId(),
      readingNames: Promise.resolve(null),
      isSent: false,
      partOperations: [],
      storedParts: null,
      isCutOff: false,
      failureCode: null,
    };
    this.#asking = asking;
    this.#problem = null;
    const lastMessage = this.#messages.at(-1);
    const { aboutTableIds, isReview = false } =
      lastMessage?.author === "person" ? $state.snapshot(lastMessage) : {};
    const messages = this.#messages.slice(firstSentIndex(this.#messages)).map((message) => ({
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
    if (asking.continued !== null) {
      this.#continued.set(asking.answerId, asking.continued);
    }
    this.#settleViewProblems();
    this.#keeper.noteChange();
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
      asking.readingNames = this.#ports.readNames().catch(() => null);
      const question: AssistantQuestion = {
        providerHost: this.#provider.host,
        keyOwner: keyOwnerOf(this.#provider),
        revision,
        messages,
        selectedTableIds: aboutTableIds ?? this.#ports.selectedTableIds(),
        isReview,
        suggestedOperations: asking.continued?.changes?.operations ?? [],
      };
      let readingSince = performance.now();
      for await (const event of this.#ports.ask(question, asking.controller.signal)) {
        if (!isCurrent()) {
          return;
        }
        this.#take(event, asking);
        // What came while the page was busy is there at once, and would be read in one long task.
        if (isPageShown() && performance.now() - readingSince > readingMilliseconds) {
          await nextTask();
          readingSince = performance.now();
        }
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
    this.#keeper.noteChange();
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
        answer.findings = [...(answer.findings ?? []), ...findingCards(event.findings)];
        this.#findingChecks.noteChange();
        break;
      }
      case "layout":
        this.#keep(answerId, { layout: event.layout });
        answer.layout = event.layout;
        break;
      case "suggestion":
        answer.addedTableCount = event.addedTableCount;
        this.#keep(answerId, {
          changes: { operations: event.operations, needsIds: false, names: {} },
        });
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
    const kept = this.contentsOf(answerId) ?? noContents;
    this.#contents.set(answerId, { ...kept, ...contents });
  }

  /** Makes the suggestion of an answer that ended before the server could: of its whole parts only. */
  #keepWholeParts(asking: Asking): void {
    if (asking.partOperations.length > 0 && !this.contentsOf(asking.answerId)?.changes) {
      this.#keep(asking.answerId, { changes: changesOfWholeParts(asking) });
    }
  }

  /** The chat as the storage gets it, also in the middle of an answer. */
  #chatToKeep(): KeptChat {
    const asking = this.#asking;
    let messages = $state.snapshot(this.#messages);
    if (asking !== null && asking.replaced !== null && !this.#hasAnything(asking.answerId)) {
      // After a reload nothing more comes of the new answer, so the old one is there again.
      messages = [...messages.slice(0, -1), $state.snapshot(asking.replaced)];
    }
    const keptMessages = messages.slice(-mostKeptMessages);
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never changed
    const contents = new Map<string, KeptContents>();
    for (const { id } of keptMessages) {
      const answerContents =
        asking?.answerId === id ? this.#contentsSoFar(asking) : this.contentsOf(id);
      const continued = this.#continued.get(id) ?? null;
      if (answerContents !== null || continued !== null) {
        contents.set(id, { contents: answerContents ?? noContents, continued });
      }
    }
    return { messages: keptMessages, contents };
  }

  /** With the whole parts, which are offered when the page is loaded again meanwhile (AI-07.5). */
  #contentsSoFar(asking: Asking): AnswerContents | null {
    const contents = this.contentsOf(asking.answerId);
    const count = asking.partOperations.length;
    if (count === 0 || contents?.changes) {
      return contents;
    }
    if (asking.storedParts?.count !== count) {
      const changes = changesOfWholeParts(asking);
      asking.storedParts = { count, contents: { ...(contents ?? noContents), changes } };
    }
    return asking.storedParts.contents;
  }

  /**
   * Shows a chat from the storage in place of this one. An answer that was being written is a stopped
   * one, and only what this tab applied itself can be undone here.
   */
  #takeUp({ messages, contents }: KeptChat, undoProblem: string): void {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- gone at the end of this call
    const ownSuggestions = new Map<string, AssistantSuggestion | null>();
    for (const message of this.#messages) {
      if (message.author === "assistant" && this.#applied.has(message.id)) {
        ownSuggestions.set(message.id, $state.snapshot(message.suggestion));
      }
    }
    this.#contents.clear();
    this.#continued.clear();
    for (const [answerId, kept] of contents) {
      this.#contents.set(answerId, kept.contents);
      if (kept.continued !== null) {
        this.#continued.set(answerId, kept.continued);
      }
    }
    this.#messages = messages.map((message) => {
      if (message.author === "person") {
        return message;
      }
      const { suggestion } = message;
      const findings = findingsAfterReload(message, contents.get(message.id));
      return {
        ...message,
        ...(findings === undefined ? {} : { findings }),
        status: message.status === "writing" ? "stopped" : message.status,
        suggestion:
          ownSuggestions.get(message.id) ??
          (suggestion?.state === "applied" ? { ...suggestion, undoProblem } : suggestion),
      };
    });
    for (const answerId of ownSuggestions.keys()) {
      if (this.#answerWithId(answerId) === null) {
        this.#applied.forget(answerId);
      }
    }
    this.#settleViewProblems();
    this.#findingChecks.noteChange();
    for (const message of [...this.#messages]) {
      // The page was closed before the core had counted them.
      if (message.author === "assistant" && message.suggestion === null) {
        void this.#count(message.id).then(() => {
          this.#takePlaceOfContinued(message.id);
          this.#settleViewProblems();
        });
      }
    }
  }

  /** Another tab stored this chat, or somebody deleted it: by a new chat, by signing out. */
  async #followOtherTab(event: ChatEvent): Promise<void> {
    if (event === "removed") {
      this.#empty();
      this.#keeper.dropWrites();
      return;
    }
    const kept = await this.#keeper.read();
    if (kept === null) {
      return;
    }
    if (this.#asking === null && this.#viewing === null && !this.#keeper.isPending) {
      this.#takeUp(kept, assistantMessages.undoProblems.otherTab);
    } else {
      // This tab stores its own chat in a moment, which is then the newest.
      this.#followStates(kept);
    }
  }

  /** Takes over what another tab applied or undid, so that nothing is applied twice. */
  #followStates({ messages }: KeptChat): void {
    for (const message of messages) {
      const theirs = message.author === "assistant" ? message.suggestion : null;
      const own = this.#answerWithId(message.id)?.suggestion;
      if (theirs && own && theirs.state !== "open" && !this.#applied.has(message.id)) {
        const { otherTab } = assistantMessages.undoProblems;
        own.state = theirs.state;
        own.undoProblem = theirs.state === "applied" ? otherTab : null;
      }
    }
    this.#settleViewProblems();
    if (this.#viewing !== null) {
      const { answerId, controller } = this.#viewing;
      if (answerId === null) {
        // What the diagram has of the findings by now, their review says itself.
        return;
      }
      const isApplied = this.#answerWithId(answerId)?.suggestion?.state === "applied";
      if (isApplied || this.#viewProblemOf(answerId) !== null) {
        controller.abort();
      }
    }
  }

  /** Takes everything of the chat away here. What was applied stays in the diagram. */
  #empty(): void {
    this.dropAnswer();
    for (const { id } of this.#messages) {
      this.#applied.forget(id);
    }
    this.#messages = [];
    this.#contents.clear();
    this.#continued.clear();
    this.#problem = null;
  }

  #endAnswer(asking: Asking, status: Exclude<AssistantAnswer["status"], "writing">): void {
    const answer = writtenAnswer(this.#messages);
    if (answer !== null) {
      answer.status = status;
      this.#keeper.noteChange();
      if (asking.replaced !== null) {
        this.#forgetAnswer(asking.replaced.id);
      }
      void this.#offerChanges(asking);
      void this.#nameFindings(asking);
    }
  }

  /** Keeps the names of what the findings' changes are about, for when it is deleted. */
  async #nameFindings({ answerId, readingNames }: Asking): Promise<void> {
    const findings = this.contentsOf(answerId)?.findings ?? [];
    const operations = findings.flatMap((finding) => finding.operations ?? []);
    if (operations.length === 0) {
      return;
    }
    const namesIn = await readingNames;
    if (namesIn !== null && this.contentsOf(answerId)?.findings === findings) {
      this.#keep(answerId, { findingNames: namesIn(operations) });
      this.#keeper.noteChange();
      // A reason can name what is gone now.
      this.#findingChecks.noteChange();
    }
  }

  /** Whether anything of an answer came: a text, changes, findings, a layout or a reason. */
  #hasAnything(answerId: string): boolean {
    const answer = this.#answerWithId(answerId);
    const contents = this.contentsOf(answerId);
    return (
      (answer !== null && (answer.text !== "" || answer.leftOutReasons.length > 0)) ||
      (contents !== null &&
        (contents.changes !== null || contents.findings.length > 0 || contents.layout !== null))
    );
  }

  /** After Ask again brought nothing the answer from before is there again. False when it did. */
  #putReplacedBack({ answerId, replaced }: Asking): boolean {
    if (replaced === null || this.#hasAnything(answerId)) {
      return false;
    }
    this.#forgetAnswer(answerId);
    this.#messages.splice(-1, 1, replaced);
    this.#keeper.noteChange();
    if (this.contentsOf(replaced.id)?.changes) {
      this.#takePlaceOfContinued(replaced.id);
    }
    this.#settleViewProblems();
    if (replaced.suggestion?.state !== "applied") {
      void this.#count(replaced.id);
    }
    return true;
  }

  /** The answer is not in the chat any more. */
  #forgetAnswer(answerId: string): void {
    this.#contents.delete(answerId);
    this.#continued.delete(answerId);
    this.#applied.forget(answerId);
  }

  /**
   * Offers what the answer would change, counted by the core. It takes the place of what the answer goes
   * on from, also when it does not fit just now: it has the same changes, so only one may be offered.
   */
  async #offerChanges(asking: Asking): Promise<void> {
    const { answerId, continued } = asking;
    const changes = this.contentsOf(answerId)?.changes;
    if (changes) {
      const namesIn = await asking.readingNames;
      if (this.contentsOf(answerId)?.changes !== changes) {
        // The chat was emptied meanwhile.
        return;
      }
      const names = { ...continued?.changes?.names, ...namesIn?.(changes.operations) };
      this.#keep(answerId, { changes: { ...changes, names } });
      await this.#count(answerId);
      if (this.#answerWithId(answerId) === null) {
        return;
      }
      this.#takePlaceOfContinued(answerId);
    }
    this.#settleViewProblems();
    this.#keeper.noteChange();
  }

  /**
   * Ends the offer of what the answer goes on from. What was applied or undone keeps its line, since Undo
   * and Redo still change it.
   */
  #takePlaceOfContinued(answerId: string): void {
    const continued = this.#continued.get(answerId);
    const earlierAnswer = continued ? this.#answerWithId(continued.answerId) : null;
    const state = earlierAnswer?.suggestion?.state ?? "open";
    if (earlierAnswer !== null && state === "open") {
      earlierAnswer.suggestion = null;
      this.#keep(earlierAnswer.id, { changes: null });
    }
  }

  /** Says at each suggestion whether it can be viewed now, after anything that can change that. */
  #settleViewProblems(): void {
    for (const message of this.#messages) {
      if (message.author === "assistant" && message.suggestion !== null) {
        message.suggestion.viewProblem = this.#viewProblemOf(message.id);
      }
    }
  }

  /**
   * An answer that goes on from another one has its changes too, with other ids: with both applied each
   * table would be there twice. So only the later one can be viewed, and not while the earlier one is
   * applied, as after a Redo.
   */
  #viewProblemOf(answerId: string): string | null {
    const suggestion = this.#answerWithId(answerId)?.suggestion;
    if (suggestion && suggestion.state !== "applied" && !this.contentsOf(answerId)?.changes) {
      return assistantMessages.isNotStored;
    }
    let earlier = this.#continued.get(answerId);
    while (earlier && earlier.changes !== null) {
      if (this.#answerWithId(earlier.answerId)?.suggestion?.state === "applied") {
        return assistantMessages.isAppliedInPart;
      }
      earlier = this.#continued.get(earlier.answerId);
    }
    for (const [laterId, { answerId: earlierId, changes }] of this.#continued) {
      const isReplaced = this.#asking?.replaced?.id === laterId;
      if (earlierId !== answerId || changes === null || isReplaced) {
        continue;
      }
      if (this.#asking?.answerId === laterId) {
        return assistantMessages.isContinued;
      }
      if (this.contentsOf(laterId)?.changes) {
        return assistantMessages.isInLaterAnswer;
      }
      const laterProblem = this.#viewProblemOf(laterId);
      if (laterProblem !== null) {
        return laterProblem;
      }
    }
    return null;
  }

  /** Has the core count what the answer would change on the diagram as it is now (AI-07.1). */
  async #count(answerId: string): Promise<void> {
    const changes = this.contentsOf(answerId)?.changes;
    if (!changes) {
      return;
    }
    const reviewed = await this.#ports
      .reviewChanges(changes)
      .catch(() => ({ problem: assistantMessages.notCounted }));
    const answer = this.#answerWithId(answerId);
    const isStillOffered =
      this.contentsOf(answerId)?.changes === changes && answer?.suggestion?.state !== "applied";
    if (answer === null || !isStillOffered) {
      return;
    }
    if (answer.suggestion === null || changes.needsIds) {
      this.#keeper.noteChange();
    }
    // It can come while the answer is gone on with already.
    const viewProblem = this.#viewProblemOf(answerId);
    const earlier: Omit<AssistantSuggestion, "problem"> = {
      counts: null,
      state: "open",
      undoProblem: null,
      ...answer.suggestion,
      viewProblem,
    };
    if ("problem" in reviewed) {
      answer.suggestion = { ...earlier, problem: reviewed.problem };
      return;
    }
    if (changes.needsIds) {
      const { operations } = reviewed;
      this.#keep(answerId, { changes: { ...changes, operations, needsIds: false } });
    }
    const { counts, effects } = reviewed;
    answer.suggestion = { ...earlier, counts, ...(effects && { effects }), problem: null };
  }

  #answerWithId(answerId: string): AssistantAnswer | null {
    const replaced = this.#asking?.replaced;
    if (replaced?.id === answerId) {
      // It can come back, so it has to know what became of its changes.
      return replaced;
    }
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
    if (this.#hasAnything(asking.answerId)) {
      this.#endAnswer(asking, "failed");
    } else if (!this.#putReplacedBack(asking)) {
      const [question] = this.#messages.splice(-2);
      if (question?.author === "person" && question.aboutTableIds !== undefined) {
        const { text, aboutTableIds, isReview = false } = $state.snapshot(question);
        this.#messageInField = { text, aboutTableIds: aboutTableIds ?? [], isReview };
      }
      this.#keeper.noteChange();
      this.#forgetAnswer(asking.answerId);
      this.#settleViewProblems();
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
      this.#problem = problemText(code, keyOwnerOf(this.#provider));
    }
  }

  /**
   * Nothing goes to another host than the one the person agreed to, or with another's key (AI-13.4). The
   * notice comes with the new provider only: until then the server refuses whatever is sent to the old one.
   */
  async #askForConsentAgain(): Promise<void> {
    const provider = await this.#ports.readProvider().catch(() => undefined);
    if (provider) {
      if (keyOwnerOf(provider) !== keyOwnerOf(this.#provider)) {
        // Those were counted for the other key. The next answer tells how many there are, if any.
        this.#setMessagesLeft(null, nextMidnightUtc());
      }
      this.#provider = provider;
      this.#consent = "provider_changed";
    } else {
      const code = provider === null ? "not_found" : "unreachable";
      this.#problem = problemText(code, keyOwnerOf(this.#provider));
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

/** The changes of an answer that ended before the server could make its suggestion. */
function changesOfWholeParts({ partOperations, continued }: Asking): AnswerChanges {
  const operations = [...(continued?.changes?.operations ?? []), ...partOperations];
  return { operations, needsIds: true, names: {} };
}

/**
 * The cards of an answer from the storage. They are made of what is stored of its findings, since a chat
 * from before there were cards has nothing else, and a change can have been too large to store.
 */
function findingsAfterReload(
  { findings }: AssistantAnswer,
  kept: KeptContents | undefined,
): AssistantFinding[] | undefined {
  const storedFindings = kept?.contents.findings ?? [];
  return storedFindings.length === 0
    ? findings
    : findingCards(storedFindings).map((card, position) => ({
        ...card,
        isDismissed: findings?.[position]?.isDismissed ?? false,
      }));
}

/** A hidden page gets a task of its own only once a second, and has nobody who would wait. */
const isPageShown = () => typeof document !== "undefined" && document.visibilityState === "visible";

/** When a new day of messages begins (AI-11.6). */
function nextMidnightUtc(): Date {
  return new Date((Math.floor(Date.now() / millisecondsOfADay) + 1) * millisecondsOfADay);
}

/** Whose key a question to this provider is paid with. */
function keyOwnerOf({ keyOwner }: AssistantProvider): "own" | "instance" {
  return keyOwner ?? "instance";
}

/** What to do and who can, by the code of the failure (AI-11.3) and whose key it was (AI-13.4). */
export function problemText(code: string, keyOwner: "own" | "instance" = "instance"): string {
  const texts: Record<string, string> = {
    ...assistantMessages.problems,
    ...assistantMessages.refusals,
    ...(keyOwner === "own" ? assistantMessages.ownKeyProblems : {}),
  };
  return Object.hasOwn(texts, code) ? texts[code]! : assistantMessages.unknownProblem;
}
