// The chat of the design preview's AI tab: it begins as one of the made-up chats and answers by itself,
// a piece at a time. Nothing leaves the page and nothing outlives a reload.
import type { Operation } from "@dbtablesketch/core-protocol";
import { untrack } from "svelte";

import {
  isNewChatCommand,
  writtenAnswer,
  type ArrangedObjects,
  type ArrangeOutcome,
  type AssistantAnswer,
  type AssistantChat,
  type AssistantFinding,
  type AssistantProvider,
  type ChatMessage,
  type FindingCheck,
  type FindingPlace,
  type QuickMessage,
} from "#lib/features/assistant/assistant-chat.ts";
import {
  fakeAnswerPieces,
  fakeChat,
  fakeFindingOperations,
  fakeProvider,
} from "#lib/features/assistant/fake-chats.ts";
import { isChangeThere } from "#lib/features/assistant/change-is-there.ts";
import { tablesWithFindings } from "#lib/features/assistant/finding-badges.ts";
import { FindingChecks } from "#lib/features/assistant/finding-checks.svelte.ts";
import {
  changesTogether,
  whyNotTogether,
  type ChosenFinding,
} from "#lib/features/assistant/findings-together.ts";
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { PreviewChangeTrials } from "./preview-change-trials.ts";
import type { PreviewReview } from "./preview-changes.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

const pieceMilliseconds = 250;

export type PreviewAssistantPorts = {
  diagram: PreviewDiagram;
  /** A core of its own, which tries the change of a finding on the diagram. */
  startSession: () => Promise<CoreSession>;
  gridStep: () => number | null;
  areCommentsShown: () => boolean;
  fitToView: () => void;
  /** Opens the review of the preview's own changes, and tells whether they were applied. */
  reviewChanges: (onEnd: (outcome: "applied" | "closed") => void) => void;
  /** Opens a review of other changes. */
  showReview: (review: PreviewReview) => void;
};

export class PreviewAssistantChat implements AssistantChat {
  readonly provider: AssistantProvider;
  readonly closedReason: string | null;
  readonly limitEndsAt: Date | null;
  readonly isNotKept: boolean;
  unseenMessageCount = $state(0);
  draft = $state("");
  consent = $state<AssistantChat["consent"]>("given");
  problem = $state<string | null>(null);
  messagesLeft = $state<number | null>(null);

  readonly #ports: PreviewAssistantPorts;
  readonly #trials: PreviewChangeTrials;
  readonly #findingChecks: FindingChecks;
  #isTakingFindings = false;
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

  readonly tablesWithFindings = $derived.by(() =>
    tablesWithFindings(this.#messages, (place) => this.findingCheckOf(place)?.state === "done"),
  );

  constructor(viewName: string, ports: PreviewAssistantPorts) {
    this.#ports = ports;
    this.#trials = new PreviewChangeTrials(ports.diagram, ports.startSession, ports.gridStep);
    this.#findingChecks = new FindingChecks({
      places: () => this.#checkedFindings(),
      changesOf: (place) => this.#findingAt(place)?.changes ?? null,
      check: ({ operations }, isListed) => this.#checkFinding(operations, isListed),
      followDiagram: (listener) =>
        $effect.root(() => {
          $effect(() => {
            void ports.diagram.changeCount;
            untrack(listener);
          });
        }),
    });
    const chat = fakeChat(viewName) ?? { messages: [] };
    this.provider = chat.provider ?? fakeProvider;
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
    if (this.#isTakingFindings || check?.state !== "open" || check.listed === null) {
      return null;
    }
    this.#isTakingFindings = true;
    try {
      const { answer } = check.listed.reviewed;
      const now = await this.#trials.check(answer.ops);
      if ("answer" in now && now.answer.digest === answer.digest) {
        const { applyPreviewChanges } = await import("./preview-changes.ts");
        applyPreviewChanges(
          this.#ports.diagram,
          check.listed.reviewed,
          assistantMessages.undoLabel,
        );
      }
      await this.#findingChecks.check(place);
      const isStillOpen = this.findingCheckOf(place)?.state === "open";
      return isStillOpen ? assistantMessages.findings.diagramChanged : null;
    } finally {
      this.#isTakingFindings = false;
    }
  }

  async reviewFindings(answerId: string, positions: readonly number[]): Promise<string | null> {
    const findings = positions
      .toSorted((a, b) => a - b)
      .flatMap((position) => this.#findingAt({ answerId, position }) ?? []);
    if (this.#isTakingFindings || findings.length === 0) {
      return null;
    }
    this.#isTakingFindings = true;
    try {
      const reason = await whyNotTogether(findings, async ({ operations }) => {
        const checked = await this.#trials.check(operations);
        return "problem" in checked
          ? { problem: checked.problem, operationIndex: checked.failed?.index ?? null }
          : null;
      });
      if (reason === null) {
        await this.#showReview(await this.#trials.review(changesTogether(findings).operations));
      }
      return reason;
    } catch {
      return assistantMessages.findings.notReviewed;
    } finally {
      this.#isTakingFindings = false;
    }
  }

  #showReview(reviewed: PreviewReview["reviewed"]): Promise<void> {
    const focusedBefore = document.activeElement;
    return new Promise((resolve) =>
      this.#ports.showReview({
        title: assistantMessages.reviewTitle,
        undoLabel: assistantMessages.undoLabel,
        reviewed,
        onEnd: () => {
          if (focusedBefore instanceof HTMLElement && focusedBefore.isConnected) {
            focusedBefore.focus();
          }
          resolve();
        },
      }),
    );
  }

  async #checkFinding(operations: readonly Operation[], isListed: boolean): Promise<FindingCheck> {
    const checkOperations = (remaining: Operation[]) => this.#trials.check(remaining);
    const checked = await this.#trials.check(operations);
    if (await isChangeThere(operations, checked, checkOperations)) {
      return { state: "done" };
    }
    if ("problem" in checked) {
      return { state: "unfit", problem: checked.problem };
    }
    if (!isListed) {
      return { state: "open", listed: null };
    }
    const [reviewed, { reviewedChanges }] = await Promise.all([
      this.#trials.review(operations),
      import("#lib/features/change-review/reviewed-changes.ts"),
    ]);
    return { state: "open", listed: { reviewed, changes: await reviewedChanges(reviewed) } };
  }

  #checkedFindings(): FindingPlace[] {
    return this.#messages.flatMap(({ id }) =>
      this.#findingsOf(id).flatMap(({ hasChange, isDismissed }, position) =>
        hasChange && !isDismissed ? [{ answerId: id, position }] : [],
      ),
    );
  }

  #findingAt({ answerId, position }: FindingPlace): ChosenFinding | null {
    const finding = this.#findingsOf(answerId)[position];
    const operations = fakeFindingOperations[position % fakeFindingOperations.length] ?? [];
    return finding?.hasChange
      ? { title: finding.title, changes: { operations, needsIds: false, names: {} } }
      : null;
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
    this.#findingChecks.noteChange();
  }

  async arrangeTables(objects: ArrangedObjects): Promise<ArrangeOutcome> {
    const { diagram, areCommentsShown, fitToView } = this.#ports;
    try {
      const places = await this.#trials.arrange(objects, areCommentsShown());
      if (places === null) {
        return "nothing_moves";
      }
      const { undoLabel } = assistantMessages.arranging;
      diagram.resetAllPositions(places.tables, places.notes, undoLabel);
      fitToView();
      return "arranged";
    } catch {
      return "failed";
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
