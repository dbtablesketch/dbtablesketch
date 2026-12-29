<!-- Copies text that was typed and cannot be sent from where it is. -->
<script lang="ts">
  import CopyIcon from "@lucide/svelte/icons/copy";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { copyText } from "#lib/features/sharing/copy-text.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  let { text }: { text: string } = $props();
</script>

<Button
  variant="outline"
  size="xs"
  onclick={() => void copyText(text, discussionMessages.textCopy)}
>
  <CopyIcon aria-hidden="true" />{discussionMessages.copyText}
</Button>
