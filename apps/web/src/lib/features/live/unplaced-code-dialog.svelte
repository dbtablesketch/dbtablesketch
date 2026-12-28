<script lang="ts">
  // Typed code of an earlier page that has no place in the code any more, since somebody else changed
  // the same lines (RT-06.2): the text to copy, and nothing of theirs is replaced. The design preview
  // shows it with `?show=unplaced-code`.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { liveMessages } from "#lib/i18n/live-messages.ts";

  import { copyTypedText } from "./typed-text.ts";

  type Props = {
    /** The typed lines, a text for each place. Nothing is shown without any. */
    texts: readonly string[];
    onClose: () => void;
  };

  let { texts, onClose }: Props = $props();
  const labels = liveMessages.unplacedCode;
  const wholeText = $derived(texts.join("\n\n"));
</script>

<Dialog.Root
  open={texts.length > 0}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      onClose();
    }
  }}
>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description}
      </Dialog.Description>
    </Dialog.Header>
    <!-- Reached by Tab, so a long text scrolls with the arrow keys too. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre
      class="max-h-[50vh] overflow-auto rounded-md border px-3 py-2 font-mono text-sm focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      role="region"
      aria-label={labels.code}
      tabindex="0">{wholeText}</pre>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => void copyTypedText(wholeText)}>
        {labels.copy}
      </Button>
      <Button onclick={onClose}>{labels.close}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
