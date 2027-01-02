<script lang="ts">
  // The guided tour over an editor (NV-10.4, NV-10.5): the page is dimmed but for the step's control,
  // with the step's bubble beside it, and the end comes after the last one. Nothing of the editor is
  // blocked, and it is asked only through `stage`.
  import { onDestroy, untrack } from "svelte";

  import { codeEditorAttribute, isTyping } from "#lib/commands/shortcuts.ts";

  import type { GuidedTour } from "./guided-tour.svelte.ts";
  import { freeArea, placeTourBubble, type TourBubblePlace } from "./tour-bubble-place.ts";
  import TourEnd from "./tour-end.svelte";
  import type { TourStage } from "./tour-stage.ts";
  import TourStepBubble from "./tour-step-bubble.svelte";
  import type { TourStep } from "./tour-steps.ts";
  import { findTourStop } from "./tour-stops.ts";
  import { watchPageLayout } from "./watch-page-layout.ts";

  type Props = {
    tour: GuidedTour;
    stage: TourStage;
    startPagePath: string;
    onNewDiagram: () => void;
  };

  let { tour, stage, startPagePath, onNewDiagram }: Props = $props();

  let bubbleHeight = $state(0);
  let place = $state.raw<TourBubblePlace | null>(null);
  let isEndClosed = $state(false);

  /** Done once the editor shows the step's control where it stays. */
  let showing: Promise<void> = Promise.resolve();

  $effect(() => {
    const view = tour.step?.show;
    untrack(() => {
      stage.restore();
      showing = view ? stage.show(view) : Promise.resolve();
    });
  });
  onDestroy(() => stage.restore());

  // The control moves with panels, the window and the canvas, so it is measured again after a change on
  // the page, and only another place is drawn.
  $effect(() => {
    const step = tour.step;
    const height = bubbleHeight;
    if (!step || height === 0) {
      return;
    }
    let control: Element | null = null;
    let drawnPlace = "";
    function measure(shownStep: TourStep) {
      const pageWindow = {
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
      };
      const found = findTourStop(shownStep, freeArea(height, pageWindow), control);
      control = found?.element ?? null;
      const nextPlace = placeTourBubble(found?.box ?? null, height, pageWindow);
      const nextPlaceText = JSON.stringify(nextPlace);
      if (nextPlaceText !== drawnPlace) {
        drawnPlace = nextPlaceText;
        place = nextPlace;
      }
    }

    let hasLeft = false;
    let stopWatching: (() => void) | null = null;
    void showing.then(() => {
      if (!hasLeft) {
        stopWatching = watchPageLayout(() => measure(step));
      }
    });
    return () => {
      hasLeft = true;
      stopWatching?.();
    };
  });

  /** A menu or a dialog that is open closes with Escape itself, and so does what is typed in. */
  function isEscapeTaken(target: EventTarget | null): boolean {
    return (
      isTyping(target) ||
      (target instanceof Element && target.closest(`[${codeEditorAttribute}]`) !== null) ||
      document.querySelector(
        "[role=menu][data-state=open], [role=dialog][data-state=open], [role=listbox]",
      ) !== null
    );
  }

  /** Before the page's own listeners, while what the key would close is still open. */
  function skipWithEscape(event: KeyboardEvent) {
    if (event.key === "Escape" && tour.step && !isEscapeTaken(event.target)) {
      event.preventDefault();
      event.stopPropagation();
      tour.skip();
    }
  }
</script>

<svelte:window onkeydowncapture={skipWithEscape} />

{#if tour.step}
  {#if place?.litArea}
    <!-- One shadow dims the rest: a filter over the canvas would cost a frame on each pan. -->
    <div
      aria-hidden="true"
      data-tour-lit-area
      class="pointer-events-none fixed z-40 rounded-md outline-2 outline-blueprint"
      style:left="{place.litArea.left}px"
      style:top="{place.litArea.top}px"
      style:width="{place.litArea.width}px"
      style:height="{place.litArea.height}px"
      style:box-shadow="0 0 0 200vmax rgb(0 0 0 / 0.45)"
    ></div>
  {/if}
  <!-- A bubble of its own for each step, so each one takes the focus and is read out. -->
  {#key tour.step.id}
    <TourStepBubble
      title={tour.step.title}
      text={tour.step.text}
      stepNumber={tour.stepNumber}
      stepTotal={tour.steps.length}
      place={place?.bubble ?? null}
      bind:height={bubbleHeight}
      onBack={() => tour.back()}
      onNext={() => tour.next()}
      onFinish={() => tour.finish()}
      onSkip={() => tour.skip()}
    />
  {/key}
{/if}
<TourEnd
  isOpen={tour.hasEnded && !isEndClosed}
  {startPagePath}
  {onNewDiagram}
  onClose={() => (isEndClosed = true)}
/>
