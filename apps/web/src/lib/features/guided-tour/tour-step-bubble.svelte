<script lang="ts">
  // One step of the guided tour (NV-10.4, NV-10.5): a title, one or two sentences, its number, and
  // Back, Next and Skip tour. It takes the focus when it comes, and the arrow keys go back and forth
  // only while it has it, since they move tables on the canvas. Tab stays among its buttons; F6 leaves it
  // for the editor behind, of which it is the last region, and comes back (NV-10.6).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { focusNextRegion } from "#lib/features/shell/region-cycle.ts";
  import { tourMessages } from "#lib/i18n/tour-messages.ts";

  type Props = {
    title: string;
    text: string;
    stepNumber: number;
    stepTotal: number;
    /** Null until it was measured; it is invisible until then. */
    place: { left: number; top: number; width: number } | null;
    height?: number;
    onBack: () => void;
    onNext: () => void;
    onFinish: () => void;
    onSkip: () => void;
  };

  let {
    title,
    text,
    stepNumber,
    stepTotal,
    place,
    height = $bindable(0),
    onBack,
    onNext,
    onFinish,
    onSkip,
  }: Props = $props();

  const bubbleId = $props.id();
  const isFirstStep = $derived(stepNumber === 1);
  const isLastStep = $derived(stepNumber === stepTotal);

  /** Tab after the last button goes to the first one, and back with Shift. */
  function keepTabInside(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    const bubble = event.currentTarget;
    const buttons = [...bubble.querySelectorAll("button")];
    const focused = document.activeElement;
    const isLeaving = event.shiftKey
      ? focused === bubble || focused === buttons.at(0)
      : focused === buttons.at(-1);
    if (isLeaving) {
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons.at(0))?.focus();
    }
  }

  function handleKeys(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    // Option+Tab is how Safari reaches every control, so it stays inside as Tab does.
    if ((event.altKey && event.key !== "Tab") || event.ctrlKey || event.metaKey) {
      return;
    }
    if (event.key === "Tab") {
      keepTabInside(event);
    } else if (event.key === "F6") {
      // The editor's own F6 rests in a dialog, which the bubble is.
      event.preventDefault();
      focusNextRegion(event.shiftKey ? -1 : 1);
    } else if (!event.shiftKey) {
      stepWithArrowKeys(event);
    }
  }

  function stepWithArrowKeys(event: KeyboardEvent) {
    if (event.key === "ArrowLeft" && !isFirstStep) {
      event.preventDefault();
      onBack();
    } else if (event.key === "ArrowRight" && !isLastStep) {
      event.preventDefault();
      onNext();
    }
  }

  function takeFocus(bubble: HTMLElement) {
    bubble.focus({ preventScroll: true });
  }
</script>

<div
  {@attach takeFocus}
  bind:offsetHeight={height}
  role="dialog"
  aria-labelledby="{bubbleId}-title"
  aria-describedby="{bubbleId}-count {bubbleId}-text"
  tabindex="-1"
  data-tour-step
  data-editor-region="tour"
  class="fixed z-40 rounded-xl bg-popover p-4 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 {place
    ? ''
    : 'opacity-0'}"
  style:left="{place?.left ?? 12}px"
  style:top="{place?.top ?? 12}px"
  style:width="{place?.width ?? 320}px"
  onkeydown={handleKeys}
>
  <div class="flex items-baseline justify-between gap-3">
    <h2 id="{bubbleId}-title" class="text-base font-medium">{title}</h2>
    <span id="{bubbleId}-count" class="shrink-0 font-mono text-xs text-muted-foreground">
      {tourMessages.stepCount(stepNumber, stepTotal)}
    </span>
  </div>
  <p id="{bubbleId}-text" class="mt-1.5 text-muted-foreground">{text}</p>
  <div class="mt-4 flex items-center gap-2">
    <Button variant="ghost" size="sm" class="mr-auto -ml-2" onclick={onSkip}>
      {tourMessages.skip}
    </Button>
    {#if !isFirstStep}
      <Button variant="outline" size="sm" onclick={onBack}>{tourMessages.back}</Button>
    {/if}
    {#if isLastStep}
      <Button size="sm" onclick={onFinish}>{tourMessages.finish}</Button>
    {:else}
      <Button size="sm" onclick={onNext}>{tourMessages.next}</Button>
    {/if}
  </div>
</div>
