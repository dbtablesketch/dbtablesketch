<script lang="ts">
  // One person or group in Manage access: who it is, what they really have (TM-04.3, TM-04.5), the
  // level given here and Remove.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import PersonAvatar from "#lib/components/person-avatar.svelte";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import AccessLevelChoice from "./access-level-choice.svelte";
  import { givenLevelOf, isHigher, levelsFor, type AccessEntry } from "./people-access-rules.ts";

  type Props = {
    entry: AccessEntry;
    isOneself: boolean;
    removeButtonId: string;
    /** The level null takes the entry out. */
    onChoose: (entry: AccessEntry, level: AccessLevel | null) => void;
  };

  let { entry, isOneself, removeButtonId, onChoose }: Props = $props();

  const labels = peopleMessages.manageAccess;
  const noteId = $props.id();

  const note = $derived.by(() => {
    if (entry.kind === "group") {
      return entry.isEveryone ? labels.everyone : labels.group;
    }
    const levelName = labels.levels[entry.level];
    return entry.source.kind === "group" && isHigher(entry.level, givenLevelOf(entry))
      ? labels.stillFromGroup(levelName, entry.source.name)
      : labels.givenDirectly(levelName);
  });
</script>

<li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2" data-access-entry={entry.name}>
  <div class="flex min-w-0 flex-1 basis-40 items-start gap-3">
    {#if entry.kind === "person"}
      <PersonAvatar name={entry.name} photoAddress={entry.photoAddress ?? null} size="medium" />
    {/if}
    <div class="min-w-0 flex-1">
      <p class="font-medium wrap-anywhere">
        {entry.name}
        {#if isOneself}
          <span class="font-normal text-foreground/80">{labels.you}</span>
        {/if}
        {#if entry.kind === "person" && entry.isGuest}
          <span class="rounded-full border bg-muted px-1.5 py-0.5 text-xs">{labels.guest}</span>
        {/if}
      </p>
      {#if entry.kind === "person"}
        <p class="text-xs wrap-anywhere text-foreground/80">{entry.email}</p>
      {/if}
      <p id={noteId} class="text-xs wrap-anywhere text-foreground/80">{note}</p>
    </div>
  </div>
  <div class="flex items-center gap-2">
    <AccessLevelChoice
      name={entry.name}
      level={givenLevelOf(entry)}
      levels={levelsFor(entry)}
      describedBy={noteId}
      onChoose={(level) => onChoose(entry, level)}
    />
    <Button
      id={removeButtonId}
      variant="outline"
      size="sm"
      aria-label={labels.removeAccessOf(entry.name)}
      onclick={() => onChoose(entry, null)}>{labels.remove}</Button
    >
  </div>
</li>
