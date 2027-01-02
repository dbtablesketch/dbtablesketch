<script lang="ts">
  // People and groups in Manage access (TM-04.3 to TM-04.5): who manages the diagram as one line
  // that cannot be changed, then each group and person with the level given here, what a person
  // really has when a group gives more, and Remove. A team's diagram has the search on top. Guests
  // have a list of their own below (TM-06).
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { shareMessages } from "#lib/i18n/share-messages.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import AccessEntryRow from "./access-entry-row.svelte";
  import GuestAccessList from "./guest-access-list.svelte";
  import OwnAccessDialog from "./own-access-dialog.svelte";
  import { entryKeyOf, type AccessEntry } from "./people-access-rules.ts";
  import type { PeopleAccess } from "./people-access.svelte.ts";
  import PeopleSearch from "./people-search.svelte";

  let { people }: { people: PeopleAccess } = $props();

  const labels = peopleMessages.manageAccess;
  const listId = $props.id();
  let heading = $state<HTMLElement | null>(null);
  let guestsHeading = $state<HTMLElement | null>(null);
  /** What the last change did, for a screen reader. */
  let notice = $state("");
  /** A change that takes something from the person who makes it, which is asked first (TM-07.3). */
  let askedChange = $state.raw<{ entry: AccessEntry; level: AccessLevel | null } | null>(null);
  let isOwnAccessAsked = $state(false);

  const removeButtonId = (entry: AccessEntry) => `${listId}-remove-${entryKeyOf(entry)}`;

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
      (entry.kind === "person" && entry.isGuest ? guestsHeading : heading)?.focus();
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
          {#each managers as manager, position (manager.userId)}{position > 0
              ? ", "
              : ""}{manager.name}{#if manager.userId === people.ownUserId}<span
                class="font-normal text-foreground/80">&nbsp;{labels.you}</span
              >{/if}{/each}
        </p>
        <p class="text-xs text-foreground/80">
          {teamId === null ? labels.owner : labels.teamManagers}
        </p>
      </li>
      {#each people.teamEntries as entry (entryKeyOf(entry))}
        <AccessEntryRow
          {entry}
          isOneself={entry.kind === "person" && entry.userId === people.ownUserId}
          removeButtonId={removeButtonId(entry)}
          onChoose={choose}
        />
      {/each}
    </ul>
  {/if}
</section>

{#if people.status !== "failed" && people.accessList !== null}
  <GuestAccessList {people} {removeButtonId} onChoose={choose} bind:heading={guestsHeading} />
{/if}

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
