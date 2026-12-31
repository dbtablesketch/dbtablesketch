<script lang="ts">
  // Changes seen before they are applied (PR-03, AI-07.2, AI-08): the diagram as it would be, drawn
  // as compare mode draws it, with everything the changes do listed beside it. Nothing is changed
  // before Apply. It works in a core session of its own, so the open diagram is not touched. It
  // knows nothing of where the changes come from: the caller has the core try them, says what Apply
  // does, and may hand over a newer review at any time, which takes the place of the one shown.
  import "#lib/features/canvas-ui/change-marks.css";
  import "./change-review.css";

  import { onMount, untrack, type Snippet } from "svelte";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import ReadOnlyCanvas, { type CanvasPlace } from "#lib/features/shell/read-only-canvas.svelte";
  import { changeLossMessages as lossLabels } from "#lib/i18n/change-loss-messages.ts";
  import { changeReviewMessages as labels } from "#lib/i18n/change-review-messages.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import { nextTask } from "#lib/state/next-task.ts";
  import type { Viewport } from "#lib/state/viewport-state.svelte.ts";

  import ChangeLosses from "./change-losses.svelte";
  import ChangeReviewBar from "./change-review-bar.svelte";
  import ChangeReviewList from "./change-review-list.svelte";
  import { meantChanges, type ChangesThatDoNotFit } from "./meant-changes.ts";
  import { namesAtOnce } from "./names-at-once.ts";
  import {
    reviewedChanges,
    type ReviewedChanges,
    type ReviewedPatch,
    type ReviewEntryRow,
  } from "./reviewed-changes.ts";

  type Props = {
    title: string;
    /** The patch as the core tried it; null until it has, or when it does not run. */
    reviewed: ReviewedPatch | null;
    /** In place of `reviewed`, what is known of changes that do not run (PR-05.2). */
    unfitting?: ChangesThatDoNotFit | null;
    /** What the changes are about, above their list, such as who sent them. */
    about?: Snippet;
    /** Whether this person may apply the changes at all; without it there is no Apply. */
    isApplyOffered?: boolean;
    /** Why the changes cannot be applied, in words; Apply is then disabled. */
    refusal?: string | null;
    /** Something to say beside the changes, such as that the diagram has changed. */
    notice?: string | null;
    /** Applies the review that is on the screen. Apply waits until it is done. */
    onApply: (reviewed: ReviewedPatch) => Promise<void>;
    /** Close and Escape. The caller puts the focus back to where it was. */
    onClose: () => void;
    class?: string;
  };

  type Drawing = {
    /** Null for changes that do not run. */
    reviewed: ReviewedPatch | null;
    readChanges: () => Promise<ReviewedChanges>;
  };

  let {
    title,
    reviewed,
    unfitting = null,
    about,
    isApplyOffered = true,
    refusal = null,
    notice = null,
    onApply,
    onClose,
    class: extraClass = "",
  }: Props = $props();

  const session = new CoreSession(startCoreWorker());
  const started = session.start(appVersion);
  // Told by the drawing that waits for it.
  started.catch(() => undefined);

  let screen = $state<HTMLElement | null>(null);
  let canvas = $state<ReadOnlyCanvas | null>(null);
  /** What is on the screen; a newer review takes its place once its document is open. */
  let shown = $state.raw<{
    /** Null for changes that do not run. */
    reviewed: ReviewedPatch | null;
    changes: ReviewedChanges;
  } | null>(null);
  /** Why the newest review could not be drawn. */
  let problem = $state<string | null>(null);
  /** Where the canvas looked, for the next review's canvas. */
  let canvasView = $state.raw<Viewport | null>(null);
  let areLayoutChangesShown = $state(false);
  let isUnchangedHidden = $state(false);
  let currentKey = $state<string | null>(null);
  let isApplying = $state(false);
  let isDrawing = false;
  /** The newest review, while an earlier one is still being drawn. */
  let waitingDrawing: Drawing | null = null;
  let isClosed = false;

  onMount(() => {
    screen?.focus();
    return () => {
      isClosed = true;
      session.close();
    };
  });

  $effect(() => {
    const newest = reviewed;
    const newestUnfitting = unfitting;
    if (newest) {
      untrack(
        () => void drawNext({ reviewed: newest, readChanges: () => reviewedChanges(newest) }),
      );
    } else if (newestUnfitting) {
      untrack(
        () =>
          void drawNext({
            reviewed: null,
            readChanges: () => meantChanges(newestUnfitting),
          }),
      );
    }
  });

  /** One after the other, so an earlier review never takes the place of a later one. */
  async function drawNext(drawing: Drawing): Promise<void> {
    waitingDrawing = drawing;
    problem = null;
    if (isDrawing) {
      return;
    }
    isDrawing = true;
    while (waitingDrawing !== null && !isClosed) {
      const next: Drawing = waitingDrawing;
      waitingDrawing = null;
      await draw(next);
    }
    isDrawing = false;
  }

  /** In several tasks, so that a large diagram never makes the page wait (PR-03.7). */
  async function draw({ reviewed: newest, readChanges }: Drawing): Promise<void> {
    const isDropped = () => isClosed || waitingDrawing !== null;
    try {
      await started;
      if (isDropped()) {
        return;
      }
      const changes = await readChanges();
      await nextTask();
      if (isClosed) {
        return;
      }
      const text = JSON.stringify(changes.comparison.document);
      await nextTask();
      if (isClosed) {
        return;
      }
      await session.open(new TextEncoder().encode(text).buffer as ArrayBuffer);
      // Shown even when a newer one came meanwhile: it is what the session has open now.
      if (!isClosed) {
        canvasView = canvas?.currentView() ?? canvasView;
        shown = { reviewed: newest, changes };
      }
    } catch (error) {
      if (!isDropped()) {
        problem = error instanceof Error ? error.message : String(error);
      }
    }
  }

  // --- The list and its steps ---

  const rows = $derived(shown?.changes.rows(areLayoutChangesShown) ?? []);
  let areAllLossesNamed = $state(false);
  const losses = $derived(shown?.changes.losses(areAllLossesNamed ? Infinity : namesAtOnce) ?? []);
  const steps = $derived(
    rows.filter((row): row is ReviewEntryRow => row.type !== "heading" && row.isStep),
  );
  const currentIndex = $derived(steps.findIndex(({ key }) => key === currentKey));
  const currentStep = $derived.by(() => {
    const row = steps[currentIndex];
    return row && shown ? { index: currentIndex, text: shown.changes.textOf(row).sentence } : null;
  });

  const noIds: ReadonlySet<string> = new Set();
  const unchangedIds = $derived(isUnchangedHidden && shown ? shown.changes.unchangedIds() : noIds);

  /** Goes to the next or the previous change, round at the ends, and shows it. */
  function step(direction: 1 | -1): void {
    if (steps.length === 0) {
      return;
    }
    const start = currentIndex === -1 && direction === -1 ? 0 : currentIndex;
    show(steps[(start + direction + steps.length) % steps.length]!);
  }

  function show(row: ReviewEntryRow): void {
    if (!shown) {
      return;
    }
    currentKey = row.key;
    const place: CanvasPlace = shown.changes.textOf(row).place;
    if (place.objectIds.some((id) => unchangedIds.has(id))) {
      // An issue can be at a table that does not change.
      isUnchangedHidden = false;
    }
    if (place.objectIds.length > 0) {
      canvas?.locate(place);
    }
  }

  // --- Apply and Close ---

  const shownRefusal = $derived(
    refusal ?? problem ?? (shown?.changes.isEmpty ? labels.nothingToApply : null),
  );
  /**
   * Only what is on the screen is applied, so Apply waits for a newer review to be drawn. One that
   * lists the same changes (its digest says so) keeps nobody waiting while others go on working.
   */
  const canApply = $derived(
    shown !== null &&
      shown.reviewed !== null &&
      shown.reviewed.answer.digest === reviewed?.answer.digest &&
      isApplyOffered &&
      shownRefusal === null &&
      !isApplying,
  );

  async function apply(): Promise<void> {
    if (!canApply || !shown?.reviewed) {
      return;
    }
    isApplying = true;
    try {
      await onApply(shown.reviewed);
    } finally {
      isApplying = false;
    }
  }

  /** A line's popup is a dialog too, on this canvas or the one behind, but no question. */
  function isMenuOrQuestionOpen(): boolean {
    return [...document.querySelectorAll("[role=menu], [role=dialog]")].some(
      (element) => element.closest("[inert], [data-change-review]") === null,
    );
  }

  /**
   * Escape closes, before the canvas would clear its selection, but first closes an open menu or a
   * question the editor behind asks. While the changes are applied it does nothing.
   */
  function closeOnEscape(event: KeyboardEvent): void {
    if (event.key !== "Escape" || event.defaultPrevented || isMenuOrQuestionOpen()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!isApplying) {
      onClose();
    }
  }
</script>

<svelte:window onkeydowncapture={closeOnEscape} />

<div
  bind:this={screen}
  tabindex="-1"
  data-change-review
  class="flex h-dvh flex-col overflow-hidden bg-background outline-none {extraClass}"
>
  <ChangeReviewBar
    {title}
    changes={shown?.changes ?? null}
    isLoading={shown === null && shownRefusal === null}
    {currentStep}
    stepCount={steps.length}
    {areLayoutChangesShown}
    onShowLayoutChanges={(areShown) => (areLayoutChangesShown = areShown)}
    isHidingOffered={shown !== null && shown.reviewed !== null}
    {isUnchangedHidden}
    onHideUnchanged={(isHidden) => (isUnchangedHidden = isHidden)}
    refusal={shown ? shownRefusal : null}
    notice={shown ? notice : null}
    {isApplyOffered}
    {canApply}
    {isApplying}
    onPrevious={() => step(-1)}
    onNext={() => step(1)}
    onApply={() => void apply()}
    {onClose}
  />
  <main class="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
    {#if shown}
      <div class="isolate flex min-h-0 min-w-0 flex-1">
        {#key shown}
          <ReadOnlyCanvas
            bind:this={canvas}
            {session}
            changeMarks={shown.changes.comparison.marks}
            hiddenObjectIds={unchangedIds}
            startView={canvasView}
          />
        {/key}
      </div>
      {#if rows.length > 0 || about}
        <div
          class="flex h-2/5 shrink-0 flex-col border-t bg-card md:h-auto md:w-96 md:border-t-0 md:border-l"
        >
          {#if about}
            <!-- It scrolls, so the keyboard has to reach it, also where it has no button. -->
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div
              role="group"
              aria-label={title}
              tabindex="0"
              data-testid="change-review-about"
              class="max-h-1/2 shrink-0 overflow-y-auto border-b focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              {@render about()}
            </div>
          {/if}
          {#if shown.reviewed === null}
            <p class="shrink-0 border-b px-3 py-2 text-xs" data-testid="change-review-as-sent">
              {labels.asSent}
            </p>
          {/if}
          {#if losses.length > 0}
            <!-- Always in view: the list below it scrolls by itself. -->
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div
              role="region"
              aria-label={lossLabels.title}
              tabindex="0"
              class="max-h-1/4 shrink-0 overflow-y-auto border-b p-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <ChangeLosses {losses} onShowAll={() => (areAllLossesNamed = true)} />
            </div>
          {/if}
          {#if rows.length > 0}
            <div class="min-h-0 flex-1">
              <ChangeReviewList changes={shown.changes} {rows} {currentKey} onChoose={show} />
            </div>
          {/if}
        </div>
      {/if}
    {:else if shownRefusal !== null}
      <div role="alert" class="m-auto max-w-md p-6 text-center text-sm">
        <p class="font-medium">{problem === null ? labels.notApplicable : labels.failed}</p>
        <p class="mt-1 wrap-anywhere text-muted-foreground">{shownRefusal}</p>
      </div>
    {/if}
  </main>
</div>
