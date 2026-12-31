// The review of changes over the editor (AI-07.3, AI-08, PR-03.6): `show` takes a patch from
// anywhere, has the open diagram's core try it, and resolves once the person has applied or closed
// it. While it is open it follows the diagram, so what is on the screen is what Apply does. Nothing
// is changed, saved or sent before that.
import type { Id, Operation } from "@dbtablesketch/core-protocol";
import { tick, untrack } from "svelte";

import { CoreRequestError } from "#lib/core";
import { focusRegion } from "#lib/features/shell/region-cycle.ts";
import { changeReviewStateMessages as labels } from "#lib/i18n/change-review-state-messages.ts";
import { afterFrame } from "#lib/state/after-frame.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import { loadChangeReview } from "./load-change-review.ts";
import { namesIn } from "./object-names.ts";
import type { ChangesThatDoNotFit, ListedChanges } from "./meant-changes.ts";
import { ReviewOutdatedError } from "./review-outdated-error.ts";
import type { PatchReview, ReviewedPatch } from "./reviewed-changes.ts";

/** The diagram behind an open review is tried again at most this often. */
const millisecondsBetweenReviews = 1000;

/** A patch from anywhere, and what is known of it. */
export type ChangesToReview = {
  operations: Operation[];
  /**
   * Whether what it adds has its ids for good, as the server gives them. Otherwise its writer chose
   * them, and they get new ones here.
   */
  hasOwnIds?: boolean;
  /** What an earlier review of the patch listed, for the answer's `edited_since` (PR-05.3). */
  firstChanges?: ListedChanges;
  /** The name of an object the diagram may not have any more. */
  nameOf?: (id: Id) => string | null;
  /** Says why an operation does not run, in place of the review's own words (PR-05.2). */
  describeMisfit?: (misfit: Misfit) => string;
};

/** An operation that does not run on the diagram as it is. */
export type Misfit = {
  operation: Operation;
  error: CoreRequestError;
  /** The name an object has, or had when it was seen last. */
  nameOf: (id: Id) => string | null;
};

export type ReviewRequest = ChangesToReview & {
  /** What the changes are, above the review. */
  title: string;
  /** The undo step's name. */
  undoLabel: string;
  /** What is said when the diagram has changed what is listed. */
  changedNotice?: string;
  /** Whether the person may apply the changes; asked again whenever something it reads changes. */
  isApplyOffered?: () => boolean;
  /**
   * Changes that do not fit the diagram are shown with the reason too, and can fit later (PR-05.2).
   * With `firstChanges` the diagram is drawn as it is, and that list says what was meant.
   */
  isShownWithoutFit?: boolean;
  /** Closes the review when it ends, and nothing can be applied from it any more. */
  signal?: AbortSignal;
  /** Asks the person what has to be asked before Apply. After a no all stays as it is. */
  askBeforeApplying?: () => Promise<boolean>;
  /**
   * Applies what was reviewed in place of the open diagram's core, such as at the server (PR-05.4).
   * After a `ReviewOutdatedError` the diagram is looked at again; any other failure is said, and the
   * person can try once more. It may open the diagram again, which the review waits for.
   */
  applyReviewed?: (reviewed: ReviewedPatch) => Promise<void>;
  /**
   * Called with what was applied, before `show` resolves, and the number of its undo step
   * (`HistoryState.undoStep`); null when `applyReviewed` made no step here.
   */
  onApplied?: (reviewed: ReviewedPatch, undoStep: number | null) => void;
  /** Called just before the review covers the editor, to close what handed the changes over. */
  onShown?: () => void;
};

export type ReviewOutcome =
  | { outcome: "applied" }
  | { outcome: "closed" }
  /** Nothing was shown. The index, from 0, is that of the operation that does not run. */
  | { outcome: "refused"; reason: string; operationIndex: number | null };

/** What the core says of changes, or why they do not fit the diagram, in words. */
export type TriedChanges = { reviewed: ReviewedPatch } | { problem: string };

/** The operation that does not run, by its place from 0, and the object that the core named. */
export type FailedOperation = { index: number; code: string; objectId: unknown };

/** As `TriedChanges`, without the diagram as it is; `failed` is null when no operation is to blame. */
export type CheckedChanges =
  { answer: PatchReview } | { problem: string; failed: FailedOperation | null };

/** What became of changes that were applied without a review on the screen. */
export type AppliedAtOnce =
  | { undoStep: number | null }
  /** Nothing was changed. `isOutdated`: they would do something else by now, so they are to be tried again. */
  | { problem: string; isOutdated: boolean };

/** Which diagram is open, and whether this tab edits it. */
type OpenDiagram = { openCount: number; isEditingHere: boolean };

type ChangeReviewPorts = {
  session: CoreSession;
  gridStep: () => number | null;
  /** Null while no diagram is ready. */
  openDiagram: () => OpenDiagram | null;
  /** Whether something else is over the canvas, such as compare mode or the docs. */
  isCanvasCovered: () => boolean;
  /** Why the person may not change the diagram now, in words; null when they may. */
  changeRefusal: () => string | null;
  /** Shows on the canvas what was applied. */
  showApplied: (answer: PatchReview) => void;
  /** Says why a review was closed by something else than the person. */
  tellClosed: (reason: string) => void;
};

type ReviewScreen = {
  title: string;
  ChangeReview: Awaited<ReturnType<typeof loadChangeReview>>["default"];
};

/** One review from `show` until it is applied or closed. */
type Visit = {
  request: ReviewRequest;
  /** From the first answer on with its operations, so what they add keeps its ids and places. */
  changes: ChangesToReview;
  hasAnswer: boolean;
  snapStep: number | null;
  diagram: OpenDiagram;
  focusedBefore: Element | null;
  resolve: (outcome: ReviewOutcome) => void;
  stopListening: () => void;
};

export class ChangeReviewState {
  readonly #ports: ChangeReviewPorts;
  #visit = $state.raw<Visit | null>(null);
  /** The review over the editor; null until the core has tried the changes. */
  screen = $state.raw<ReviewScreen | null>(null);
  reviewed = $state.raw<ReviewedPatch | null>(null);
  /** In place of `reviewed` while the changes do not fit and a list of them is known. */
  unfitting = $state.raw<ChangesThatDoNotFit | null>(null);
  /** That what is listed is not what was listed before, or why Apply did not work and may next time. */
  notice = $state<string | null>(null);
  /** Why the changes do not fit the diagram as it is now. */
  #problem = $state<string | null>(null);
  readonly isApplyOffered = $derived.by(() => this.#visit?.request.isApplyOffered?.() ?? true);
  /** To whom Apply is not offered nobody says why it would be off. */
  readonly refusal = $derived.by(
    () => (this.isApplyOffered ? this.#ports.changeRefusal() : null) ?? this.#problem,
  );
  /** The diagram of the last review that fitted, for the names of what was deleted since. */
  #lastBase: ArrayBuffer | null = null;

  #isLooking = false;
  #isApplying = false;
  /** Whether the open review waited for the right to change the diagram. */
  #wasHeldBack = false;
  /** Whether the diagram changed after the last look at it began. */
  #isOutdated = false;
  #lastLookAt = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(ports: ChangeReviewPorts) {
    this.#ports = ports;
  }

  /** Whether a review is open or about to be. */
  get isOpen(): boolean {
    return this.#visit !== null;
  }

  /**
   * Shows what the operations would do to the open diagram, and resolves with what the person did.
   * Changes that do not run are refused at once, and nothing is shown.
   */
  show = async (request: ReviewRequest): Promise<ReviewOutcome> => {
    const diagram = this.#ports.openDiagram();
    if (this.isOpen || diagram === null || this.#ports.isCanvasCovered()) {
      return refused(this.isOpen ? labels.alreadyOpen : labels.covered);
    }
    if (request.signal?.aborted) {
      return { outcome: "closed" };
    }
    return new Promise((resolve) => this.#start(request, diagram, resolve));
  };

  /** Tries changes on the open diagram as a review does, without showing anything. */
  tryChanges = async (changes: ChangesToReview): Promise<TriedChanges> => {
    try {
      return { reviewed: await this.#tryOnDiagram(changes, this.#ports.gridStep()) };
    } catch (error) {
      return { problem: this.#wordsOf(error, changes) };
    }
  };

  /** The same for who asks often and shows no more than whether the changes fit (AI-04.5). */
  checkChanges = async (changes: ChangesToReview): Promise<CheckedChanges> => {
    const { session } = this.#ports;
    try {
      await session.whenEditsSettle();
      return { answer: await this.#askForReview(changes, this.#ports.gridStep()) };
    } catch (error) {
      const index = operationIndexOf(error);
      return {
        problem: this.#wordsOf(error, changes),
        failed:
          error instanceof CoreRequestError && index !== null
            ? { index, code: error.code, objectId: error.details.id }
            : null,
      };
    }
  };

  /**
   * Applies what `tryChanges` gave, for who listed all of it to the person already (AI-04.4). As in a
   * review the core compares the digest, so what was listed is applied, or nothing.
   */
  applyListed = async (
    { answer }: Pick<ReviewedPatch, "answer">,
    undoLabel: string,
  ): Promise<AppliedAtOnce> => {
    const isCovered = this.#ports.openDiagram() === null || this.#ports.isCanvasCovered();
    const refusal =
      (this.isOpen ? labels.alreadyOpen : isCovered ? labels.covered : null) ??
      this.#ports.changeRefusal();
    if (refusal !== null) {
      return { problem: refusal, isOutdated: false };
    }
    let undoStep: number | null;
    try {
      undoStep = await this.#ports.session.applyReviewed(
        undoLabel,
        { ops: answer.ops, digest: answer.digest },
        this.#ports.gridStep(),
      );
    } catch (error) {
      return {
        problem: this.#wordsOf(error, { operations: answer.ops }),
        isOutdated: error instanceof CoreRequestError && error.code !== "unsupported",
      };
    }
    await tick();
    this.#ports.showApplied(answer);
    return { undoStep };
  };

  #start(request: ReviewRequest, diagram: OpenDiagram, resolve: Visit["resolve"]): void {
    const stopFollowing = this.#ports.session.onChange(() => this.#noteChange());
    const closeAtEnd = () => this.#closeAtEnd(visit);
    request.signal?.addEventListener("abort", closeAtEnd);
    const visit: Visit = {
      request,
      changes: request,
      hasAnswer: false,
      snapStep: this.#ports.gridStep(),
      diagram,
      focusedBefore: document.activeElement,
      resolve,
      stopListening: () => {
        stopFollowing();
        request.signal?.removeEventListener("abort", closeAtEnd);
      },
    };
    this.#visit = visit;
    this.#isOutdated = false;
    void this.#open(visit);
  }

  async #open(visit: Visit): Promise<void> {
    this.#isLooking = true;
    this.#lastLookAt = Date.now();
    // Both at once; a failed load is told once the core has answered.
    const loading = loadChangeReview();
    loading.catch(() => undefined);
    try {
      const reviewed = await this.#firstLook(visit);
      const { default: ChangeReview } = await loading;
      if (visit !== this.#visit) {
        return;
      }
      if (reviewed !== null) {
        this.#take(reviewed, visit);
      }
      if (visit.request.onShown) {
        visit.request.onShown();
        // A dialog that closes there keeps the focus to itself until then.
        await tick();
        if (visit !== this.#visit) {
          return;
        }
      }
      this.screen = { title: visit.request.title, ChangeReview };
    } catch (error) {
      if (visit === this.#visit) {
        this.#end(
          error instanceof CoreRequestError
            ? refused(this.#wordsOf(error, visit.changes), operationIndexOf(error))
            : refused(labels.loadFailed),
        );
      }
      return;
    } finally {
      if (visit === this.#visit) {
        this.#isLooking = false;
      }
    }
    this.#lookLater();
  }

  /** Null for changes that do not fit and are shown all the same, with the reason. */
  async #firstLook(visit: Visit): Promise<ReviewedPatch | null> {
    try {
      return await this.#tryOnDiagram(visit.changes, visit.snapStep);
    } catch (error) {
      if (!visit.request.isShownWithoutFit || operationIndexOf(error) === null) {
        throw error;
      }
      await this.#showMisfit(error, visit);
      return null;
    }
  }

  /** Says why the changes do not fit, and shows what was meant where that is known. */
  async #showMisfit(error: unknown, visit: Visit): Promise<void> {
    const { firstChanges: listed } = visit.changes;
    const base =
      listed === undefined || operationIndexOf(error) === null
        ? null
        : await this.#ports.session.serialize({ markSaved: false }).catch(() => null);
    if (visit !== this.#visit) {
      return;
    }
    this.#problem = this.#wordsOf(error, visit.changes, base);
    if (listed !== undefined && base !== null) {
      this.unfitting = { base, listed };
      this.reviewed = null;
      this.notice = null;
    }
  }

  #take(reviewed: ReviewedPatch, visit: Visit): void {
    if (!visit.hasAnswer) {
      visit.hasAnswer = true;
      visit.changes = { ...visit.changes, operations: reviewed.answer.ops, hasOwnIds: true };
    }
    this.#lastBase = reviewed.base;
    this.reviewed = reviewed;
    this.unfitting = null;
  }

  /** The diagram as it is and what the changes do to it: asked together, so nothing comes between. */
  async #tryOnDiagram(changes: ChangesToReview, snapStep: number | null): Promise<ReviewedPatch> {
    const { session } = this.#ports;
    await session.whenEditsSettle();
    const [base, answer] = await Promise.all([
      session.serialize({ markSaved: false }),
      this.#askForReview(changes, snapStep),
    ]);
    return { base, answer };
  }

  #askForReview(
    { operations, hasOwnIds = false, firstChanges }: ChangesToReview,
    snapStep: number | null,
  ): Promise<PatchReview> {
    return this.#ports.session.reviewPatch({
      ops: operations,
      gives_ids: !hasOwnIds,
      ...(firstChanges === undefined ? {} : { first_changes: firstChanges }),
      snap_step: snapStep,
    });
  }

  // --- Following the diagram ---

  #noteChange(): void {
    this.#isOutdated = true;
    this.#lookLater();
  }

  /** Looks again when the diagram has changed, a second after the last look at the earliest. */
  #lookLater(): void {
    if (!this.#isOutdated || this.screen === null || this.#isLooking || this.#isApplying) {
      return;
    }
    const wait = Math.max(0, this.#lastLookAt + millisecondsBetweenReviews - Date.now());
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.#look(), wait);
  }

  async #look(): Promise<void> {
    const visit = this.#visit;
    if (visit === null || this.#isLooking || this.#isApplying) {
      return;
    }
    clearTimeout(this.#timer);
    this.#isLooking = true;
    this.#isOutdated = false;
    this.#lastLookAt = Date.now();
    try {
      const reviewed = await this.#tryOnDiagram(visit.changes, visit.snapStep);
      if (visit !== this.#visit) {
        return;
      }
      if (this.reviewed?.answer.digest !== reviewed.answer.digest) {
        this.notice = visit.request.changedNotice ?? labels.diagramChanged;
      }
      this.#problem = null;
      this.#take(reviewed, visit);
    } catch (error) {
      // Without a list of what was meant the last review stays on the screen, and says why.
      await this.#showMisfit(error, visit);
    } finally {
      if (visit === this.#visit) {
        this.#isLooking = false;
        this.#lookLater();
      }
    }
  }

  /** An error in words: an operation that does not run by its place, with names where there are any. */
  #wordsOf(
    error: unknown,
    { operations, nameOf, describeMisfit }: ChangesToReview,
    base: ArrayBuffer | null = null,
  ): string {
    const message = error instanceof Error ? error.message : String(error);
    const operationIndex = operationIndexOf(error);
    if (!(error instanceof CoreRequestError) || operationIndex === null) {
      return message;
    }
    // The core names what the diagram has. What was deleted since is in the last review's diagram, or
    // known to whoever handed the changes over.
    const lastNameOf = (id: Id): string | null => {
      for (const file of [base, this.#lastBase]) {
        const name = file && namesIn(file, [id]).get(id);
        if (name) {
          return name;
        }
      }
      return nameOf?.(id) ?? null;
    };
    const operation = operations[operationIndex];
    if (describeMisfit && operation) {
      return describeMisfit({ operation, error, nameOf: lastNameOf });
    }
    const { id } = error.details;
    const name = typeof id === "string" ? lastNameOf(id) : null;
    const reason = name === null ? message : message.replaceAll(id as string, () => name);
    return labels.doesNotFit(operationIndex + 1, reason);
  }

  /** Called while the editor is made: `noteEditor` hears of every change around the review. */
  followEditor(): void {
    $effect(() => {
      const diagram = this.#ports.openDiagram();
      const isChangeRefused = this.#ports.changeRefusal() !== null;
      // Heard of too when the review is shown.
      void this.screen;
      untrack(() => this.noteEditor(diagram, isChangeRefused));
    });
  }

  /**
   * Closes the review when its diagram is opened again (a core restart, a conflict's Reload) or
   * another tab takes the editing over, as compare mode closes, and looks again once the person may
   * change the diagram again.
   */
  noteEditor(diagram: OpenDiagram | null, isChangeRefused: boolean): void {
    if (this.#visit === null) {
      this.#wasHeldBack = false;
      return;
    }
    if (this.#isApplying && this.#visit.request.applyReviewed) {
      // Without a live connection the diagram is loaded again for it (PR-04.8). When nothing was applied,
      // `#goOn` looks at the editor.
      return;
    }
    const before = this.#visit.diagram;
    if (diagram?.openCount !== before.openCount) {
      this.#closeWith(labels.closedByReopening);
      return;
    }
    if (before.isEditingHere && !diagram.isEditingHere) {
      this.#closeWith(labels.closedByTakeOver);
      return;
    }
    const isHeldBack = this.screen !== null && isChangeRefused;
    if (this.#wasHeldBack && !isHeldBack) {
      this.#noteChange();
    }
    this.#wasHeldBack = isHeldBack;
  }

  #closeWith(reason: string): void {
    this.#wasHeldBack = false;
    this.#end({ outcome: "closed" });
    this.#ports.tellClosed(reason);
  }

  // --- Apply and Close ---

  /** Applies what the person saw, or nothing: the core compares the digest (AI-07.3). */
  apply = async (reviewed: ReviewedPatch): Promise<void> => {
    const visit = this.#visit;
    if (visit === null || this.#isApplying || !this.isApplyOffered || this.refusal !== null) {
      return;
    }
    this.#isApplying = true;
    clearTimeout(this.#timer);
    let undoStep: number | null = null;
    try {
      if (visit.request.askBeforeApplying && !(await visit.request.askBeforeApplying())) {
        if (visit === this.#visit && this.#goOn(visit)) {
          this.#lookLater();
        }
        return;
      }
      if (visit.request.applyReviewed) {
        this.notice = null;
        await visit.request.applyReviewed(reviewed);
      } else {
        undoStep = await this.#ports.session.applyReviewed(
          visit.request.undoLabel,
          { ops: visit.changes.operations, digest: reviewed.answer.digest },
          visit.snapStep,
        );
      }
    } catch (error) {
      if (visit !== this.#visit) {
        return;
      }
      if (!this.#goOn(visit)) {
        return;
      }
      const isOutdated = error instanceof ReviewOutdatedError;
      if (isOutdated || (error instanceof CoreRequestError && error.code !== "unsupported")) {
        // The diagram is another one by now: the new review says what the changes do to it.
        this.#isOutdated = true;
        await this.#look();
        if (visit === this.#visit && (isOutdated || error.code === "conflict")) {
          this.notice = visit.request.changedNotice ?? labels.diagramChanged;
        }
      } else if (visit.request.applyReviewed) {
        this.notice = this.#wordsOf(error, visit.changes);
        this.#lookLater();
      } else {
        this.#problem = this.#wordsOf(error, visit.changes);
        this.#lookLater();
      }
      return;
    }
    if (visit === this.#visit) {
      visit.request.onApplied?.(reviewed, undoStep);
      this.#end({ outcome: "applied" });
      await tick();
      this.#ports.showApplied(reviewed.answer);
    }
  };

  /** Nothing was applied: does what waited for it, and answers whether the review is still open. */
  #goOn(visit: Visit): boolean {
    this.#isApplying = false;
    if (visit.request.signal?.aborted) {
      this.#end({ outcome: "closed" });
      return false;
    }
    this.noteEditor(this.#ports.openDiagram(), this.#ports.changeRefusal() !== null);
    return visit === this.#visit;
  }

  close = (): void => {
    if (!this.#isApplying) {
      this.#end({ outcome: "closed" });
    }
  };

  /** What is being applied is waited for: the diagram may have it already. */
  #closeAtEnd(visit: Visit): void {
    if (visit === this.#visit && !this.#isApplying) {
      this.#end({ outcome: "closed" });
    }
  }

  /** The editor goes away, and the review with it. */
  stop(): void {
    this.#end({ outcome: "closed" });
  }

  #end(outcome: ReviewOutcome): void {
    const visit = this.#visit;
    if (visit === null) {
      return;
    }
    const wasShown = this.screen !== null;
    clearTimeout(this.#timer);
    visit.stopListening();
    this.#visit = null;
    this.screen = null;
    this.reviewed = null;
    this.unfitting = null;
    this.#lastBase = null;
    this.notice = null;
    this.#problem = null;
    this.#isLooking = false;
    this.#isApplying = false;
    this.#isOutdated = false;
    visit.resolve(outcome);
    if (wasShown) {
      void focusAgain(visit.focusedBefore);
    }
  }
}

function refused(reason: string, operationIndex: number | null = null): ReviewOutcome {
  return { outcome: "refused", reason, operationIndex };
}

export function operationIndexOf(error: unknown): number | null {
  const index = error instanceof CoreRequestError ? error.details.op_index : null;
  return typeof index === "number" ? index : null;
}

/** How long what the review covered can take to be visible again. */
const framesUntilVisible = 10;

/** Whether nothing on the page has the focus, so that nobody loses it. */
const hasNoFocus = () =>
  document.activeElement === null || document.activeElement === document.body;

/** Focuses what had the focus before the review, or the canvas when it is gone. */
async function focusAgain(focusedBefore: Element | null): Promise<void> {
  // The editor cannot take the focus while the review covers it.
  await tick();
  if (
    focusedBefore instanceof HTMLElement &&
    focusedBefore !== document.body &&
    focusedBefore.isConnected
  ) {
    focusedBefore.focus();
    // A button whose style changes slowly is still hidden in the first frame, and takes no focus then.
    for (let frame = 0; frame < framesUntilVisible && hasNoFocus(); frame += 1) {
      await new Promise<void>((resolve) => afterFrame(() => resolve()));
      if (hasNoFocus()) {
        focusedBefore.focus();
      }
    }
    return;
  }
  const canvasRegion = document.querySelector<HTMLElement>("[data-editor-region=canvas]");
  if (canvasRegion) {
    focusRegion(canvasRegion);
  }
}

/**
 * Brings what an applied patch made to the middle of the view: its new tables, notes and groups,
 * else the tables of its new columns, else what it changed. A diagram that was empty is shown whole.
 */
export function showWhatIsNew(
  { added, changed }: Pick<PatchReview, "added" | "changed">,
  index: Pick<DiagramIndex, "bounds" | "boundsOf">,
  viewport: Pick<ViewportState, "width" | "height" | "zoom" | "centerOn" | "fitTo">,
): void {
  const ownPlaces = added.filter(({ table_id: tableId }) => !tableId);
  const box = [ownPlaces, added, changed]
    .map((objects) => index.boundsOf(objects.map(({ id, table_id: tableId }) => tableId ?? id)))
    .find((bounds) => bounds !== null);
  if (!box || viewport.width === 0) {
    return;
  }
  const whole = index.bounds();
  const isWholeDiagram =
    whole !== null && (["x", "y", "w", "h"] as const).every((side) => whole[side] === box[side]);
  const fitsAtThisZoom =
    box.w * viewport.zoom <= viewport.width && box.h * viewport.zoom <= viewport.height;
  if (fitsAtThisZoom && !isWholeDiagram) {
    viewport.centerOn(box);
  } else {
    viewport.fitTo(box);
  }
}
