<script lang="ts">
  // The search among the team's members and groups in Manage access (TM-04.4): the arrow keys move
  // through the matches and Enter adds one at the level chosen beside the field.
  import { on } from "svelte/events";

  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import AccessLevelChoice from "./access-level-choice.svelte";
  import { entryKeyOf, levelsFromLowToHigh, type AccessEntry } from "./people-access-rules.ts";
  import type { PeopleAccess } from "./people-access.svelte.ts";

  type Props = {
    people: PeopleAccess;
    onAdd: (entry: AccessEntry, level: AccessLevel) => void;
  };

  let { people, onAdd }: Props = $props();

  const labels = peopleMessages.manageAccess;
  const searchId = $props.id();
  let searchedText = $state("");
  let newLevel = $state<AccessLevel>("view");
  let searchInput = $state<HTMLInputElement | null>(null);

  const matches = $derived(people.findCandidates(searchedText));
  let activePosition = $state(0);
  const activeMatch = $derived(matches[Math.min(activePosition, matches.length - 1)]);
  const matchId = (match: AccessEntry) => `${searchId}-${entryKeyOf(match)}`;

  function add(match: AccessEntry) {
    searchedText = "";
    searchInput?.focus();
    onAdd(match, newLevel);
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (matches.length === 0) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      activePosition = Math.max(0, Math.min(matches.length - 1, activePosition + step));
      document.getElementById(matchId(matches[activePosition]!))?.scrollIntoView({
        block: "nearest",
      });
    } else if (event.key === "Enter" && activeMatch !== undefined) {
      event.preventDefault();
      add(activeMatch);
    }
  }

  /**
   * Escape clears the search first, and only then closes the dialog, whose own listener is on the
   * document. A listener on the field itself, since Svelte's handlers run at the document too.
   */
  function clearOnEscape(field: HTMLInputElement) {
    return on(field, "keydown", (event) => {
      if (event.key === "Escape" && searchedText !== "") {
        event.preventDefault();
        event.stopPropagation();
        searchedText = "";
      }
    });
  }

  /** What the match has already, from a group it is in. */
  function detailOf(match: AccessEntry): string {
    if (match.kind === "group") {
      return match.isEveryone ? labels.everyone : labels.group;
    }
    return match.source.kind === "group"
      ? `${match.email} · ${labels.fromGroup(labels.levels[match.level], match.source.name)}`
      : match.email;
  }
</script>

<div class="grid gap-1.5">
  <label for={searchId} class="text-sm font-medium">{labels.search}</label>
  <div class="flex flex-wrap gap-2">
    <input
      bind:this={searchInput}
      bind:value={searchedText}
      id={searchId}
      type="text"
      role="combobox"
      aria-expanded={matches.length > 0}
      aria-controls="{searchId}-matches"
      aria-autocomplete="list"
      aria-activedescendant={activeMatch === undefined ? undefined : matchId(activeMatch)}
      autocomplete="off"
      spellcheck="false"
      placeholder={labels.searchPlaceholder}
      class="h-8 min-w-0 flex-1 basis-40 rounded-md border bg-background px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      oninput={() => (activePosition = 0)}
      onkeydown={handleKeyDown}
      {@attach clearOnEscape}
    />
    <AccessLevelChoice
      name={labels.newEntry}
      level={newLevel}
      levels={levelsFromLowToHigh}
      onChoose={(level) => (newLevel = level)}
    />
  </div>
  {#if matches.length > 0}
    <ul
      id="{searchId}-matches"
      role="listbox"
      aria-label={labels.searchMatches}
      class="max-h-48 overflow-auto rounded-md border p-1"
    >
      {#each matches as match, position (entryKeyOf(match))}
        <li
          id={matchId(match)}
          role="option"
          aria-selected={match === activeMatch}
          class="cursor-pointer rounded-md px-2 py-1.5 text-sm aria-selected:bg-accent aria-selected:text-accent-foreground"
          onpointerenter={() => (activePosition = position)}
          onclick={() => add(match)}
          onkeydown={handleKeyDown}
        >
          <span class="block font-medium wrap-anywhere">{match.name}</span>
          <span class="block text-xs wrap-anywhere text-foreground/80">{detailOf(match)}</span>
        </li>
      {/each}
    </ul>
  {/if}
  <p
    class={searchedText.trim() !== "" && matches.length === 0
      ? "text-sm text-muted-foreground"
      : "sr-only"}
    role="status"
  >
    {searchedText.trim() !== "" && matches.length === 0 ? labels.noMatches : ""}
  </p>
</div>
