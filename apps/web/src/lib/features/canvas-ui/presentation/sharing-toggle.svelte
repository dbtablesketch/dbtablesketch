<script lang="ts">
  // The presentation bar's toggle that shares one's own drawings with everybody who presents the
  // diagram (RT-09.1).
  import CastIcon from "@lucide/svelte/icons/cast";

  import BarTooltip from "./bar-tooltip.svelte";
  import { drawingSharingMessages } from "./drawing-sharing-messages.ts";

  type Props = {
    isOn: boolean;
    onToggle: () => void;
    /** The look of the bar's other buttons. */
    buttonClass: string;
  };

  let { isOn, onToggle, buttonClass }: Props = $props();
</script>

<BarTooltip label={drawingSharingMessages.shareMine}>
  {#snippet children(triggerProps)}
    <button
      {...triggerProps}
      type="button"
      class="{buttonClass} aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint"
      aria-label={drawingSharingMessages.shareMine}
      aria-pressed={isOn}
      data-share-drawings-toggle
      onclick={() => onToggle()}
    >
      <CastIcon aria-hidden="true" class="size-4" />
    </button>
  {/snippet}
</BarTooltip>
