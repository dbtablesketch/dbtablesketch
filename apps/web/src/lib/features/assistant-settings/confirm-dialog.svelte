<script lang="ts">
  // Asks before a key is deleted or an address that people use is removed (AI-13). `onConfirm` does it
  // and resolves to null, which closes the dialog, or to why it did not work, which the dialog says.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  type Props = {
    isOpen: boolean;
    title: string;
    description: string;
    cancelLabel: string;
    confirmLabel: string;
    busyLabel: string;
    onConfirm: () => Promise<string | null>;
    /** Takes the focus elsewhere when the button that opened the dialog is gone. */
    onReturnFocus: (event: Event) => void;
  };

  let {
    isOpen = $bindable(),
    title,
    description,
    cancelLabel,
    confirmLabel,
    busyLabel,
    onConfirm,
    onReturnFocus,
  }: Props = $props();

  let isBusy = $state(false);
  let problem = $state<string | null>(null);

  function changeOpen(wantsOpen: boolean) {
    if (!isBusy) {
      isOpen = wantsOpen;
      problem = null;
    }
  }

  async function confirm() {
    if (isBusy) {
      return;
    }
    isBusy = true;
    problem = null;
    try {
      problem = await onConfirm();
    } finally {
      isBusy = false;
    }
    if (problem === null) {
      isOpen = false;
    }
  }
</script>

<Dialog.Root bind:open={() => isOpen, changeOpen}>
  <Dialog.Content onCloseAutoFocus={onReturnFocus}>
    <Dialog.Header>
      <Dialog.Title class="pr-6 wrap-anywhere">{title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">{description}</Dialog.Description>
    </Dialog.Header>
    {#if problem !== null}
      <p role="alert" class="text-sm wrap-anywhere text-destructive">{problem}</p>
    {/if}
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props} disabled={isBusy}>{cancelLabel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button variant="destructive" disabled={isBusy} aria-busy={isBusy} onclick={confirm}>
        {isBusy ? busyLabel : confirmLabel}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
