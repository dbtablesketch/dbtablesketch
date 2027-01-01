<script lang="ts">
  // One conflict of the merge dialog (PG-19.3): what it is about, the value before, and Mine or Theirs,
  // each with its value. Long names and values wrap. A delete says in words what each side did.
  import { mergeMessages as labels } from "#lib/i18n/merge-messages.ts";

  import type { ChangedPlace, MergeConflict, MergeSide } from "./merge-view.ts";

  type Props = {
    conflict: MergeConflict;
    side: MergeSide;
    /** Where theirs is. */
    place: ChangedPlace;
    /** The name the two radio buttons share, one for each conflict of the page. */
    choiceName: string;
    onChoose: (side: MergeSide) => void;
  };

  let { conflict, side, place, choiceName, onChoose }: Props = $props();

  const sides: { side: MergeSide; label: string; value: string | null }[] = $derived.by(() => {
    if (conflict.type !== "delete") {
      return [
        { side: "mine", label: labels.mine, value: conflict.mine },
        { side: "other", label: labels.theirs, value: conflict.other },
      ];
    }
    const isDeletedByMe = conflict.deletedBy === "mine";
    return [
      { side: "mine", label: isDeletedByMe ? labels.keepDeleted : labels.keepMine, value: null },
      { side: "other", label: isDeletedByMe ? labels.takeTheirs : labels.deleteToo, value: null },
    ];
  });

  const deleteSentence = $derived.by(() => {
    if (conflict.type !== "delete") {
      return null;
    }
    const sentence = conflict.deletedBy === "mine" ? labels.youDeleted : labels.theyDeleted;
    const objectText = `${conflict.kindName.toLowerCase()} ${conflict.objectName}`;
    return sentence(objectText, conflict.whatChanged, place);
  });
</script>

<fieldset class="flex min-w-0 flex-col gap-2 wrap-anywhere">
  <legend class="mb-1.5 max-w-full">
    <span class="text-xs text-muted-foreground">{conflict.kindName}</span>
    <span class="font-medium">{conflict.objectName}</span>
    {#if conflict.type === "field"}
      <span class="text-muted-foreground">{conflict.fieldName}</span>
    {/if}
  </legend>

  {#if conflict.type === "field"}
    <p data-conflict-before>
      <span class="text-xs text-muted-foreground">{labels.before}</span>
      <span class="font-mono text-xs whitespace-pre-wrap">{conflict.before}</span>
    </p>
  {:else if conflict.type === "rule"}
    <p>{conflict.reason}</p>
  {:else}
    <p>{deleteSentence}</p>
    {#if conflict.changedNames.length > 0}
      <p class="font-mono text-xs text-muted-foreground">{conflict.changedNames.join(", ")}</p>
    {/if}
  {/if}

  {#if conflict.goesWith && conflict.goesWith.length > 0}
    <p data-conflict-goes-with class="text-xs text-muted-foreground">
      {labels.goesWith(conflict.goesWith.join(", "))}
    </p>
  {/if}

  <div class="grid gap-1.5 sm:grid-cols-2">
    {#each sides as choice (choice.side)}
      <label
        class="flex min-w-0 cursor-pointer items-start gap-2 rounded-md border bg-background px-3 py-2 has-checked:border-blueprint has-checked:bg-blueprint/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:checked))]:hover:bg-accent"
      >
        <input
          type="radio"
          class="mt-0.5 size-4 shrink-0 accent-blueprint outline-none"
          name={choiceName}
          value={choice.side}
          checked={side === choice.side}
          onchange={() => onChoose(choice.side)}
        />
        <span class="flex min-w-0 flex-col gap-0.5">
          <span class="font-medium">{choice.label}</span>
          {#if choice.value !== null}
            <span class="font-mono text-xs whitespace-pre-wrap">{choice.value}</span>
          {/if}
        </span>
      </label>
    {/each}
  </div>
</fieldset>
