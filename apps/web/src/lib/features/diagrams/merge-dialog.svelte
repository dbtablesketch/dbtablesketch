<script lang="ts">
  // Asked when Save finds a file, or the copy another tab saved, that changed, and both sides changed the
  // same thing (PG-19.3): each conflict with Mine or Theirs, Mine chosen at first, and both for all. Nothing is
  // written before Merge. The old choice stays below (PG-19.8). It renders props, so the design
  // preview and the real editor share it, and it is loaded when first needed, with its words.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { WindowedRows } from "#lib/features/version-history/compare/windowed-rows.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { mergeMessages as labels } from "#lib/i18n/merge-messages.ts";

  import MergeConflictRow from "./merge-conflict-row.svelte";
  import {
    chosenSide,
    type ChangedPlace,
    type MergeChoices,
    type MergeConflict,
    type MergeSide,
  } from "./merge-view.ts";

  type Props = {
    isOpen: boolean;
    /** The linked file's path; not shown for another tab's changes. */
    fileName: string;
    /** Where the other changes are; the linked file unless it says another tab. */
    place?: ChangedPlace;
    /** How many of those changes go in without a question. */
    mergedCount: number;
    conflicts: readonly MergeConflict[];
    /** Both sides changed the code, so comments of the other one's are left out (PG-19.9). */
    isOtherTextLeftOut?: boolean;
    choices: MergeChoices;
    onChoose: (conflictKey: string, side: MergeSide) => void;
    onChooseAll: (side: MergeSide) => void;
    onMerge: () => void;
    onOverwrite: () => void;
    onOpenFileVersion: () => void;
    onCancel: () => void;
  };

  let {
    isOpen,
    fileName,
    place = "file",
    mergedCount,
    conflicts,
    isOtherTextLeftOut = false,
    choices,
    onChoose,
    onChooseAll,
    onMerge,
    onOverwrite,
    onOpenFileVersion,
    onCancel,
  }: Props = $props();

  const dialogId = $props.id();
  // Only the conflicts near the view are in the page once there are many (PF-01.3).
  const windowed = new WindowedRows(() => conflicts);
  const theirsCount = $derived(
    conflicts.filter(({ key }) => chosenSide(choices, key) === "other").length,
  );
</script>

<!-- Without the lock on selecting text outside the dialog: it is set on the page's body at each press and
  taken off at the release, and both restyle every drawn table, over 50 ms in a large diagram (PG-19.9). -->
<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onCancel();
    }
  }}
>
  <Dialog.Content
    data-merge-dialog
    preventOverflowTextSelection={false}
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
  >
    <Dialog.Header class="shrink-0 border-b p-4 pr-12">
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm wrap-anywhere text-muted-foreground">
        {labels.description(fileName, conflicts.length, place)}
      </Dialog.Description>
    </Dialog.Header>

    {#if conflicts.length > 1}
      <div class="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2">
        <Button variant="outline" size="sm" onclick={() => onChooseAll("mine")}>
          {labels.mineForAll}
        </Button>
        <Button variant="outline" size="sm" onclick={() => onChooseAll("other")}>
          {labels.theirsForAll}
        </Button>
        <p role="status" class="text-xs text-muted-foreground">
          {labels.theirsChosen(theirsCount, conflicts.length)}
        </p>
      </div>
    {/if}

    <div
      data-merge-conflicts
      class="min-h-24 flex-1 overflow-y-auto"
      onscroll={() => windowed.followScroll()}
      {@attach (scroller) => windowed.observe(scroller)}
    >
      <div aria-hidden="true" style="height: {windowed.drawn.spaceAbove}px;"></div>
      <ul aria-label={labels.conflicts} class="text-sm">
        {#each windowed.drawnRows as conflict, drawnPosition (conflict.key)}
          <li
            data-row-key={conflict.key}
            aria-setsize={conflicts.length}
            aria-posinset={windowed.drawn.start + drawnPosition + 1}
            class="border-b p-4 last:border-b-0"
            {@attach windowed.measured}
          >
            <MergeConflictRow
              {conflict}
              {place}
              side={chosenSide(choices, conflict.key)}
              choiceName="{dialogId}-{conflict.key}"
              onChoose={(side) => onChoose(conflict.key, side)}
            />
          </li>
        {/each}
      </ul>
      <div aria-hidden="true" style="height: {windowed.drawn.spaceBelow}px;"></div>
    </div>

    <div class="flex shrink-0 flex-col gap-3 border-t bg-muted/40 p-4">
      {#if mergedCount > 0}
        <p>{labels.mergedAnyway(mergedCount, place)}</p>
      {/if}
      {#if isOtherTextLeftOut}
        <p data-other-text-left-out>{labels.otherTextLeftOut(place)}</p>
      {/if}
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs text-muted-foreground">{labels.oneVersionWhole}</span>
        <Button variant="outline" size="sm" onclick={onOverwrite}>
          {messages.fileChanged.overwrite}
        </Button>
        <Button variant="outline" size="sm" onclick={onOpenFileVersion}>
          {place === "file"
            ? messages.fileChanged.openFileVersion
            : messages.changedInOtherTab.openItsVersion}
        </Button>
      </div>
      <div class="flex justify-end gap-2">
        <Button variant="outline" onclick={onCancel}>{labels.cancel}</Button>
        <Button onclick={onMerge}>{labels.merge}</Button>
      </div>
    </div>
  </Dialog.Content>
</Dialog.Root>
