<script lang="ts">
  // What became of the changes that waited while the person was away, when the server did not take all
  // of them (RT-04.5): one list, each with its name and the reason, and what they had written to copy.
  // A change that a lock refused can be kept in a copy (DM-12.6). The design preview shows it with `?show=refused-changes`.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { liveMessages } from "#lib/i18n/live-messages.ts";

  import type { Conflict } from "./conflict-notice.ts";
  import { copyTypedText } from "./typed-text.ts";

  type Props = {
    /** Nothing is shown without any. */
    changes: readonly Conflict[];
    onClose: () => void;
    /** Keeps the changes in a new diagram; given when a lock refused them. */
    onSaveAsCopy?: () => void;
    /** True while the copy is made, so it is not made twice. */
    isBusy?: boolean;
  };

  let { changes, onClose, onSaveAsCopy, isBusy = false }: Props = $props();
  const labels = liveMessages.refusedChanges;
  const writtenTexts = $derived(
    changes.flatMap(({ lostText }) => (lostText === null ? [] : [lostText])),
  );
</script>

<Dialog.Root
  open={changes.length > 0}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      onClose();
    }
  }}
>
  <Dialog.Content data-refused-changes-dialog>
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {onSaveAsCopy ? labels.descriptionWhenLocked : labels.description}
      </Dialog.Description>
    </Dialog.Header>
    <!-- Reached by Tab, so a long list scrolls with the arrow keys too. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <ul
      class="max-h-[50vh] divide-y overflow-y-auto rounded-md border text-sm focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      aria-label={labels.title}
      tabindex="0"
    >
      {#each changes as change, position (position)}
        <li class="space-y-1 px-3 py-2 wrap-anywhere">
          <p>{change.text}</p>
          {#if change.isLostTextUnsaid && change.lostText !== null}
            <p class="whitespace-pre-wrap text-muted-foreground">
              {liveMessages.conflicts.written(change.lostText)}
            </p>
          {/if}
        </li>
      {/each}
    </ul>
    <Dialog.Footer>
      {#if writtenTexts.length > 0}
        <Button variant="outline" onclick={() => void copyTypedText(writtenTexts.join("\n\n"))}>
          {writtenTexts.length === 1 ? labels.copyWritten : labels.copyAllWritten}
        </Button>
      {/if}
      <Button variant={onSaveAsCopy ? "outline" : "default"} onclick={onClose}
        >{labels.close}</Button
      >
      {#if onSaveAsCopy}
        <Button disabled={isBusy} onclick={onSaveAsCopy}>{labels.saveAsCopy}</Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
