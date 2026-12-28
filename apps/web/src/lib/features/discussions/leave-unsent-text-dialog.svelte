<!--
  The question before the editor is left with text in Discussions that was not sent (D5 of the
  discussions-panel plan). Closing or reloading the tab gets the browser's own question instead.
-->
<script lang="ts">
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";

  type Props = { isOpen: boolean; onStay: () => void; onLeave: () => void };

  let { isOpen, onStay, onLeave }: Props = $props();
  const words = discussionCommandMessages.leaveDialog;
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(wantsOpen) => {
    if (!wantsOpen) {
      onStay();
    }
  }}
>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{words.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">{words.text}</Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={onStay}>{words.stay}</Button>
      <Button variant="destructive" onclick={onLeave}>{words.leave}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
