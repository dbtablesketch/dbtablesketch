// Whether the diagram has the changes of an answer (AI-07.4), as the undo history says it: Undo all on the
// message, Ctrl/Cmd+Z and Redo all come through here, so they agree. Each suggestion is one step with a
// number of its own, since every one has the same label.
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import type { HistoryCause, HistoryState } from "#lib/state/core-session.svelte.ts";

import type { AssistantSuggestion, SuggestionCounts } from "./assistant-chat.ts";

export type NextSteps = Pick<HistoryState, "undoStep" | "redoStep">;

/** The undo history of the open diagram. */
export type UndoHistory = {
  nextSteps: () => NextSteps;
  /** Calls the listener after every change, one by one, and gives what stops it. */
  follow: (listener: (nextSteps: NextSteps, cause: HistoryCause) => void) => () => void;
  /** Takes this step back if it is the next one, as Undo does, and says it or why not. */
  undo: (step: number) => Promise<void>;
};

/** What was applied, and its undo step; null when the history has none for it. */
export type AppliedChanges = { counts: SuggestionCounts; undoStep: number | null };

export type StepState = Pick<AssistantSuggestion, "state" | "undoProblem">;

/**
 * What became of a step, and whether the history still has it. `before` is whether the diagram had its
 * changes until now. Larger numbers are later steps, so the numbers on top of the two stacks tell on
 * which one it is.
 */
export function followStep(
  step: number,
  before: "applied" | "undone",
  { undoStep, redoStep }: NextSteps,
  cause: HistoryCause,
): StepState & { isInHistory: boolean } {
  const { changedSince, historyGone, refused } = assistantMessages.undoProblems;
  const isLaterOnTop = undoStep !== null && undoStep > step;
  if (cause === "opened") {
    return { state: before, undoProblem: historyGone, isInHistory: false };
  }
  if (undoStep === step) {
    return { state: "applied", undoProblem: null, isInHistory: true };
  }
  if (before === "applied" && isLaterOnTop) {
    return { state: "applied", undoProblem: changedSince, isInHistory: true };
  }
  if (!isLaterOnTop && redoStep !== null && redoStep <= step) {
    return { state: "undone", undoProblem: null, isInHistory: true };
  }
  // An undo or a redo that somebody else's change refused changed nothing, and a new step ends Redo.
  if (cause === "turned" || (before === "undone" && isLaterOnTop)) {
    return { state: before, undoProblem: refused, isInHistory: false };
  }
  // The server refused what this tab had done last, so the diagram is as it was before that.
  return before === "applied"
    ? { state: "open", undoProblem: null, isInHistory: false }
    : { state: "applied", undoProblem: refused, isInHistory: false };
}

type TellStepState = (answerId: string, state: StepState, counts: SuggestionCounts) => void;

/** The applied suggestions of a chat, by the ids of their answers, as long as the history has them. */
export class AppliedSuggestions {
  readonly #history: UndoHistory;
  readonly #tell: TellStepState;
  readonly #steps = new Map<
    string,
    { undoStep: number; counts: SuggestionCounts; state: "applied" | "undone" }
  >();
  readonly #stopFollowing: () => void;
  #isUndoing = false;

  constructor(history: UndoHistory, tell: TellStepState) {
    this.#history = history;
    this.#tell = tell;
    this.#stopFollowing = history.follow((nextSteps, cause) => {
      for (const answerId of [...this.#steps.keys()]) {
        this.#follow(answerId, nextSteps, cause);
      }
    });
  }

  add(answerId: string, { counts, undoStep }: AppliedChanges): void {
    if (undoStep === null) {
      const undoProblem = assistantMessages.undoProblems.historyGone;
      this.#tell(answerId, { state: "applied", undoProblem }, counts);
      return;
    }
    this.#steps.set(answerId, { undoStep, counts, state: "applied" });
    // The history can have changed since the step was made.
    this.#follow(answerId, this.#history.nextSteps(), "changed");
  }

  /** Takes all of it back, or nothing. A second click while that runs does nothing. */
  async undo(answerId: string): Promise<void> {
    const step = this.#steps.get(answerId);
    if (step === undefined || step.state !== "applied" || this.#isUndoing) {
      return;
    }
    this.#isUndoing = true;
    try {
      await this.#history.undo(step.undoStep);
    } finally {
      this.#isUndoing = false;
    }
  }

  /** Whether the history of this tab has the step of this answer. */
  has(answerId: string): boolean {
    return this.#steps.has(answerId);
  }

  forget(answerId: string): void {
    this.#steps.delete(answerId);
  }

  close(): void {
    this.#stopFollowing();
    this.#steps.clear();
  }

  #follow(answerId: string, nextSteps: NextSteps, cause: HistoryCause): void {
    const step = this.#steps.get(answerId);
    if (step === undefined) {
      return;
    }
    const { state, undoProblem, isInHistory } = followStep(
      step.undoStep,
      step.state,
      nextSteps,
      cause,
    );
    if (isInHistory && state !== "open") {
      step.state = state;
    } else {
      this.#steps.delete(answerId);
    }
    this.#tell(answerId, { state, undoProblem }, step.counts);
  }
}
