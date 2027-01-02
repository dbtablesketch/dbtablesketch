<!--
  The bubble beside a pin (DS-12.3), over the canvas and in its pixels. It follows its pin by a transform
  and is measured only when its own size changes. Escape closes it, but in a field with text, where the key
  does nothing, as in the panel.
-->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";

  import { bubbleWidth, placeBubble, type Box } from "./pin-places.ts";

  type Props = {
    label: string;
    /** The pin on the canvas, in pixels from its top left corner. */
    pinBox: Box;
    canvasSize: { width: number; height: number };
    /**
     * While something is done on the canvas that it would cover. It stays as it is meanwhile, and is
     * not hidden by `visibility`: its buttons have a transition of that, and could not be focused at once.
     */
    isHidden?: boolean;
    onClose: () => void;
    children: Snippet;
  };

  let { label, pinBox, canvasSize, isHidden = false, onClose, children }: Props = $props();

  let bubble = $state<HTMLElement | null>(null);
  let height = $state(0);
  const place = $derived(placeBubble(pinBox, canvasSize, height));

  onMount(() => {
    // A field for a new thread has taken it already.
    if (!bubble?.contains(document.activeElement)) {
      bubble?.focus({ preventScroll: true });
    }
  });

  function handleKey(event: KeyboardEvent) {
    const hasText = event.target instanceof HTMLTextAreaElement && event.target.value.trim() !== "";
    if (event.key === "Escape" && !event.defaultPrevented && !event.isComposing && !hasText) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  }
</script>

<!-- Its keys and its wheel are its own, and the focus starts on it. -->
<div
  bind:this={bubble}
  bind:offsetHeight={height}
  role="dialog"
  aria-label={label}
  tabindex="-1"
  data-thread-bubble
  inert={isHidden}
  data-canvas-control
  class="nowheel absolute top-0 left-0 z-30 flex flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-lg outline-none {isHidden
    ? 'opacity-0'
    : ''}"
  style="width: {bubbleWidth}px; max-height: {place.mostHeight}px; transform: translate({place.x}px, {place.y}px);"
  onkeydown={handleKey}
>
  {@render children()}
</div>
