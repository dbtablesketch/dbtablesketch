<script lang="ts">
  // Asked before Save writes a linked file that changed on disk since the app last read or wrote
  // it (PG-09.7): Overwrite, Open the file's version or Cancel; never overwritten silently. Where the
  // two versions cannot be merged it says why (PG-19.8), and a locked file offers Save as a copy in
  // place of Overwrite. It renders props, so the design preview and the real editor share it.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import type { MergeRefusal } from "./merge-view.ts";

  type Props = {
    isOpen: boolean;
    fileName: string;
    /** Why the changes cannot be merged; null when what the file held before is not known. */
    refusal?: MergeRefusal | null;
    onOverwrite: () => void;
    onOpenFileVersion: () => void;
    /** In place of Overwrite when the file is locked; without it neither is offered. */
    onSaveAsCopy?: () => void;
    onCancel: () => void;
  };

  let {
    isOpen,
    fileName,
    refusal = null,
    onOverwrite,
    onOpenFileVersion,
    onSaveAsCopy,
    onCancel,
  }: Props = $props();
  const labels = messages.fileChanged;
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onCancel();
    }
  }}
>
  <Dialog.Content data-file-changed-dialog>
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm wrap-anywhere text-muted-foreground">
        {labels.description(fileName)}
      </Dialog.Description>
    </Dialog.Header>
    {#if refusal !== null}
      <p data-merge-refusal={refusal}>{labels.refusals[refusal]}</p>
    {/if}
    <Dialog.Footer class="sm:flex-wrap">
      <Button variant="outline" onclick={onCancel}>{labels.cancel}</Button>
      <Button variant="outline" onclick={onOpenFileVersion}>{labels.openFileVersion}</Button>
      <!-- The default style: the destructive one is below 4.5:1 contrast in dark mode. -->
      {#if refusal !== "other_is_locked"}
        <Button onclick={onOverwrite}>{labels.overwrite}</Button>
      {:else if onSaveAsCopy}
        <Button onclick={onSaveAsCopy}>{labels.saveAsCopy}</Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
