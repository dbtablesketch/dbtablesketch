<!--
  Text that was typed and cannot be sent from where it is: the discussion or the message is gone, or
  the person may only read by now. It is never lost in silence, so it shows with Copy text.
-->
<script lang="ts">
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  import CopyTextButton from "./copy-text-button.svelte";

  let { text }: { text: string } = $props();
</script>

<div class="flex flex-col items-start gap-1.5 rounded-md border bg-muted/40 p-2" data-unsent-text>
  <p class="text-xs text-muted-foreground">{discussionMessages.notSent}</p>
  <!-- It scrolls, so the keyboard has to reach it. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <p
    dir="auto"
    tabindex="0"
    class="max-h-32 w-full overflow-y-auto text-sm wrap-anywhere whitespace-pre-wrap focus-visible:outline-2 focus-visible:outline-ring"
  >
    {text}
  </p>
  <CopyTextButton {text} />
</div>
