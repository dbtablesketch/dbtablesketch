<script lang="ts">
  // People and groups in Manage access (TM-04.3 to TM-04.5): who manages the diagram as one line
  // that cannot be changed, then each group and person with the level given here, what a person
  // really has when a group gives more, and Remove. A team's diagram has the search on top.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { shareMessages } from "#lib/i18n/share-messages.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import AccessLevelChoice from "./access-level-choice.svelte";
  import OwnAccessDialog from "./own-access-dialog.svelte";
  import {
    entryKeyOf,
    givenLevelOf,
    isHigher,
    levelsFor,
    type AccessEntry,
  } from "./people-access-rules.ts";
  import type { PeopleAccess } from "./people-access.svelte.ts";
  import PeopleSearch from "./people-search.svelte";

  let { people }: { people: PeopleAccess } = $props();

  const labels = peopleMessages.manageAccess;
  const listId = $props.id();
  let heading = $state<HTMLElement | null>(null);
  /** What the last change did, for a screen reader. */
  let notice = $state("");
  /** A change that takes something from the person who makes it, which is asked first (TM-07.3). */
  let askedChange = $state.raw<{ entry: AccessEntry; level: AccessLevel | null } | null>(null);
  let isOwnAccessAsked = $state(false);

  const removeButtonId = (entry: AccessEntry) => `${listId}-remove-${entryKeyOf(entry)}`;
  const noteId = (entry: AccessEntry) => `${listId}-note-${entryKeyOf(entry)}`;

  function choose(entry: AccessEntry, level: AccessLevel | null) {
    if (people.isLoweringOneself(entry, level)) {
      askedChange = { entry, level };
      isOwnAccessAsked = true;
    } else {
      void change(entry, level);
    }
  }

  async function change(entry: AccessEntry, level: AccessLevel | null) {
    notice = "";
    const changing = people.change(entry, level);
    if (level === null) {
      // Remove is gone with the entry.
      await tick();
      heading?.focus();
    }
    const problem = await changing;
    if (problem !== null) {
      toast.error(shareMessages.notChanged, { description: problem });
    } else {
      notice =
        level === null
          ? labels.removed(entry.name)
          : labels.changed(entry.name, labels.levels[level]);
    }
  }

  function noteOf(entry: AccessEntry): string {
    if (entry.kind === "group") {
      return entry.isEveryone ? labels.everyone : labels.group;
    }
    const levelName = labels.levels[entry.level];
    return entry.source.kind === "group" && isHigher(entry.level, givenLevelOf(entry))
      ? labels.stillFromGroup(levelName, entry.source.name)
      : labels.givenDirectly(levelName);
  }

  function returnFocus() {
    const removeButton =
      askedChange === null ? null : document.getElementById(removeButtonId(askedChange.entry));
    (removeButton ?? heading)?.focus();
  }
</script>

<section class="grid gap-3" aria-labelledby="{listId}-heading">
  <h3
    bind:this={heading}
    id="{listId}-heading"
    tabindex="-1"
    class="text-sm font-medium outline-none"
  >
    {labels.heading}
  </h3>
  <p class="sr-only" role="status">{notice}</p>
  {#if people.status === "failed"}
    <FormProblem lines={[labels.failed, people.problem]} />
    <Button
      variant="outline"
      size="sm"
      class="justify-self-start"
      onclick={() => void people.load()}>{labels.tryAgain}</Button
    >
  {:else if people.accessList === null}
    <p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
    </p>
  {:else}
    {@const { managers, teamId } = people.accessList}
    {#if teamId !== null}
      <PeopleSearch {people} onAdd={choose} />
    {/if}
    <ul class="divide-y rounded-md border text-sm" aria-labelledby="{listId}-heading">
      <li class="px-3 py-2" data-access-managers>
        <p class="font-medium wrap-anywhere">
          {#each managers as manager, position (manager.userId)}{#if position > 0},
            {/if}{manager.name}{#if manager.userId === people.ownUserId}<span
                class="font-normal text-foreground/80">&nbsp;{labels.you}</span
              >{/if}{/each}
        </p>
        <p class="text-xs text-foreground/80">
          {teamId === null ? labels.owner : labels.teamManagers}
        </p>
      </li>
      {#each people.entries as entry (entryKeyOf(entry))}
        <li
          class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
          data-access-entry={entry.name}
        >
          <div class="min-w-0 flex-1 basis-40">
            <p class="font-medium wrap-anywhere">
              {entry.name}
              {#if entry.kind === "person" && entry.userId === people.ownUserId}
                <span class="font-normal text-foreground/80">{labels.you}</span>
              {/if}
              {#if entry.kind === "person" && entry.isGuest}
                <span class="rounded-full border bg-muted px-1.5 py-0.5 text-xs">
                  {labels.guest}
                </span>
              {/if}
            </p>
            {#if entry.kind === "person"}
              <p class="text-xs wrap-anywhere text-foreground/80">{entry.email}</p>
            {/if}
            <p id={noteId(entry)} class="text-xs wrap-anywhere text-foreground/80">
              {noteOf(entry)}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <AccessLevelChoice
              name={entry.name}
              level={givenLevelOf(entry)}
              levels={levelsFor(entry)}
              describedBy={noteId(entry)}
              onChoose={(level) => choose(entry, level)}
            />
            <Button
              id={removeButtonId(entry)}
              variant="outline"
              size="sm"
              aria-label={labels.removeAccessOf(entry.name)}
              onclick={() => choose(entry, null)}>{labels.remove}</Button
            >
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<OwnAccessDialog
  isOpen={isOwnAccessAsked}
  isRemoval={askedChange?.level === null}
  onClose={() => (isOwnAccessAsked = false)}
  onConfirm={() => {
    isOwnAccessAsked = false;
    if (askedChange !== null) {
      void change(askedChange.entry, askedChange.level);
    }
  }}
  {returnFocus}
/>
