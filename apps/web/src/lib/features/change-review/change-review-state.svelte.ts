// The review of changes over the editor (AI-07.3, AI-08, PR-03.6): `show` takes a patch from
// anywhere, has the open diagram's core try it, and resolves once the person has applied or closed
// it. While it is open it follows the diagram, so what is on the screen is what Apply does. Nothing
// is changed, saved or sent before that.
import type { Id, Operation } from "@dbtablesketch/core-protocol";
import { tick, untrack } from "svelte";

import { CoreRequestError } from "#lib/core";
import { focusRegion } from "#lib/features/shell/region-cycle.ts";
import { changeReviewStateMessages as labels } from "#lib/i18n/change-review-state-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import { loadChangeReview } from "./load-change-review.ts";
import type { PatchReview, ReviewedPatch } from "./reviewed-changes.ts";

/** The diagram behind an open review is tried again at most this often. */
const millisecondsBetweenReviews = 1000;

export type ReviewRequest = {
  /** What the changes are, above the review. */
  title: string;
  /** The patch, with ids its writer chose for what it adds: those get new ones here. */
  operations: Operation[];
  /** The undo step's name. */
  undoLabel: string;
  /** Called just before the review covers the editor, to close what handed the changes over. */
  onShown?: () => void;
};

export type ReviewOutcome =
  | { outcome: "applied" }
  | { outcome: "closed" }
  /** Nothing was shown. The index, from 0, is that of the operation that does not run. */
  | { outcome: "refused"; reason: string; operationIndex: number | null };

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
  /** Those of the first answer, with the ids and places the objects keep in every later one. */
  operations: Operation[];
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
  /** That what is listed is not what was listed before. */
  notice = $state<string | null>(null);
  /** Why the changes do not fit the diagram as it is now. */
  #problem = $state<string | null>(null);
  readonly refusal = $derived.by(() => this.#ports.changeRefusal() ?? this.#problem);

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
    return new Promise((resolve) => this.#start(request, diagram, resolve));
  };

  #start(request: ReviewRequest, diagram: OpenDiagram, resolve: Visit["resolve"]): void {
    const visit: Visit = {
      request,
      operations: request.operations,
      snapStep: this.#ports.gridStep(),
      diagram,
      focusedBefore: document.activeElement,
      resolve,
      stopListening: this.#ports.session.onChange(() => this.#noteChange()),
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
      const reviewed = await this.#tryOnDiagram(visit, true);
      const { default: ChangeReview } = await loading;
      if (visit !== this.#visit) {
        return;
      }
      visit.operations = reviewed.answer.ops;
      this.reviewed = reviewed;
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
            ? refused(this.#wordsOf(error), operationIndexOf(error))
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

  /** The diagram as it is and what the changes do to it: asked together, so nothing comes between. */
  async #tryOnDiagram({ operations, snapStep }: Visit, givesIds: boolean): Promise<ReviewedPatch> {
    const { session } = this.#ports;
    await session.whenEditsSettle();
    const [base, answer] = await Promise.all([
      session.serialize({ markSaved: false }),
      session.reviewPatch({ ops: operations, gives_ids: givesIds, snap_step: snapStep }),
    ]);
    return { base, answer };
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
      const reviewed = await this.#tryOnDiagram(visit, false);
      if (visit !== this.#visit) {
        return;
      }
      if (this.reviewed?.answer.digest !== reviewed.answer.digest) {
        this.notice = labels.diagramChanged;
      }
      this.#problem = null;
      this.reviewed = reviewed;
    } catch (error) {
      if (visit === this.#visit) {
        // The last review stays on the screen, and says why it cannot be applied.
        this.#problem = this.#wordsOf(error);
      }
    } finally {
      if (visit === this.#visit) {
        this.#isLooking = false;
        this.#lookLater();
      }
    }
  }

  /** An error in words: an operation that does not run by its place, with names where there are any. */
  #wordsOf(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    const operationIndex = operationIndexOf(error);
    if (!(error instanceof CoreRequestError) || operationIndex === null) {
      return message;
    }
    // The core names what the diagram has. What was deleted since is in the last review's diagram.
    const { id } = error.details;
    const name =
      typeof id === "string" && this.reviewed !== null ? nameIn(this.reviewed.base, id) : null;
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
  apply = async ({ answer }: ReviewedPatch): Promise<void> => {
    const visit = this.#visit;
    if (visit === null || this.#isApplying || this.refusal !== null) {
      return;
    }
    this.#isApplying = true;
    clearTimeout(this.#timer);
    try {
      await this.#ports.session.applyReviewed(
        visit.request.undoLabel,
        { ops: visit.operations, digest: answer.digest },
        visit.snapStep,
      );
    } catch (error) {
      if (visit !== this.#visit) {
        return;
      }
      this.#isApplying = false;
      if (error instanceof CoreRequestError && error.code !== "unsupported") {
        // The diagram is another one by now: the new review says what the changes do to it.
        this.#isOutdated = true;
        await this.#look();
        if (visit === this.#visit && error.code === "conflict") {
          this.notice = labels.diagramChanged;
        }
      } else {
        this.#problem = this.#wordsOf(error);
        this.#lookLater();
      }
      return;
    }
    if (visit === this.#visit) {
      this.#end({ outcome: "applied" });
      await tick();
      this.#ports.showApplied(answer);
    }
  };

  close = (): void => {
    if (!this.#isApplying) {
      this.#end({ outcome: "closed" });
    }
  };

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
    return;
  }
  const canvasRegion = document.querySelector<HTMLElement>("[data-editor-region=canvas]");
  if (canvasRegion) {
    focusRegion(canvasRegion);
  }
}

type NamedObject = { id: Id; name?: string; columns?: NamedObject[]; indexes?: NamedObject[] };

/** An object's name in a diagram's file, with its table's for a column or an index. */
function nameIn(file: ArrayBuffer, id: Id): string | null {
  const { schema } = JSON.parse(new TextDecoder().decode(file)) as {
    schema: Record<string, NamedObject[]>;
  };
  for (const object of Object.values(schema).flat()) {
    if (object.id === id) {
      return object.name || null;
    }
    const part = [...(object.columns ?? []), ...(object.indexes ?? [])].find(
      (candidate) => candidate.id === id,
    );
    if (part !== undefined) {
      return part.name ? `${object.name}.${part.name}` : null;
    }
  }
  return null;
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
