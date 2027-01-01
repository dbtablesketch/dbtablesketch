<script lang="ts">
  // One step of the guided tour (NV-10.4, NV-10.5): a title, one or two sentences, its number, and
  // Back, Next and Skip tour. It takes the focus when it comes, and the arrow keys go back and forth
  // only while it has it, since they move tables on the canvas.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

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

  function stepWithArrowKeys(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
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
  class="fixed z-40 rounded-xl bg-popover p-4 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 {place
    ? ''
    : 'opacity-0'}"
  style:left="{place?.left ?? 12}px"
  style:top="{place?.top ?? 12}px"
  style:width="{place?.width ?? 320}px"
  onkeydown={stepWithArrowKeys}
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
