<script lang="ts">
  // The question over Manage access before somebody removes or lowers their own access (TM-07.3):
  // nobody can take that back alone.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { peopleMessages } from "#lib/i18n/people-messages.ts";

  type Props = {
    isOpen: boolean;
    /** Removing, not lowering. */
    isRemoval: boolean;
    onClose: () => void;
    onConfirm: () => void;
    returnFocus: () => void;
  };

  let { isOpen, isRemoval, onClose, onConfirm, returnFocus }: Props = $props();

  const labels = peopleMessages.manageAccess;

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen) {
      onClose();
    }
  }
</script>

<Dialog.Root bind:open={() => isOpen, changeOpen}>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      returnFocus();
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{isRemoval ? labels.removeOwnTitle : labels.lowerOwnTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">{labels.ownText}</Dialog.Description
      >
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={onClose}>{labels.cancel}</Button>
      <Button variant="destructive" onclick={onConfirm}>
        {isRemoval ? labels.removeOwn : labels.lowerOwn}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
