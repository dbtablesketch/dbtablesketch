<!-- Copies the block of code above it. A message has copies of it (`answer-buttons.ts`), and the message
  hears when one is pressed. -->
<script lang="ts">
  import CopyIcon from "@lucide/svelte/icons/copy";

  import { buttonVariants } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
</script>

<button type="button" data-slot="button" class={buttonVariants({ variant: "ghost", size: "xs" })}>
  <CopyIcon aria-hidden="true" />{assistantMessages.copyCode}
</button>
