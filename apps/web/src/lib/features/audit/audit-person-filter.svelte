<script lang="ts">
  // The filter by person of an audit log (SV-12.7): a search among the people the log names, where the
  // arrow keys move through the matches and Enter takes one. A chosen person shows in place of the
  // search until they are removed.
  import XIcon from "@lucide/svelte/icons/x";
  import { onDestroy, tick } from "svelte";

  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import { auditMessages as labels } from "#lib/i18n/audit-messages.ts";
  import type { AuditPersonChoice } from "#lib/server-api/audit-client.ts";

  type Props = {
    /** The name of the person filtered by, null without one. */
    chosenName: string | null;
    findPeople: (searchedName: string) => Promise<AuditPersonChoice[]>;
    onChoose: (person: AuditPersonChoice) => void;
    onRemove: () => void;
  };

  let { chosenName, findPeople, onChoose, onRemove }: Props = $props();

  /** How long typing pauses before the server is asked. */
  const searchPauseMilliseconds = 200;

  const searchId = $props.id();
  let searchedName = $state("");
  let isOpen = $state(false);
  /** Null until an answer has come. */
  let matches = $state.raw<AuditPersonChoice[] | null>(null);
  let hasFailed = $state(false);
  let activePosition = $state(0);
  let searchInput = $state<HTMLInputElement | null>(null);
  let removeButton = $state<HTMLButtonElement | null>(null);

  const shownMatches = $derived(isOpen ? (matches ?? []) : []);
  const activeMatch = $derived(shownMatches[activePosition]);
  const matchId = (match: AuditPersonChoice) => `${searchId}-${match.id}`;
  const searchProblem = $derived.by(() => {
    if (!isOpen) {
      return "";
    }
    return hasFailed ? labels.peopleFailed : matches?.length === 0 ? labels.noPeople : "";
  });

  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchCount = 0;
  onDestroy(() => clearTimeout(searchTimer));

  function search(pauseMilliseconds: number) {
    isOpen = true;
    clearTimeout(searchTimer);
    searchCount += 1;
    const searchNumber = searchCount;
    searchTimer = setTimeout(async () => {
      const foundPeople = await findPeople(searchedName.trim()).catch(() => null);
      // Only the answer to the last search counts.
      if (searchNumber === searchCount) {
        hasFailed = foundPeople === null;
        matches = foundPeople;
        activePosition = 0;
      }
    }, pauseMilliseconds);
  }

  function close() {
    clearTimeout(searchTimer);
    searchCount += 1;
    isOpen = false;
    matches = null;
    hasFailed = false;
  }

  async function choose(match: AuditPersonChoice) {
    close();
    searchedName = "";
    onChoose(match);
    // The choice comes back through the page's address.
    await waitFor(() => removeButton);
    removeButton?.focus();
  }

  async function remove() {
    onRemove();
    await waitFor(() => searchInput);
    searchInput?.focus();
  }

  /** Waits a moment for what the page shows next. */
  async function waitFor(element: () => HTMLElement | null) {
    for (let attempt = 0; attempt < 20 && element() === null; attempt += 1) {
      await tick();
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" && !isOpen) {
      event.preventDefault();
      search(0);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && shownMatches.length > 0) {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      activePosition = Math.max(0, Math.min(shownMatches.length - 1, activePosition + step));
      document.getElementById(matchId(shownMatches[activePosition]!))?.scrollIntoView({
        block: "nearest",
      });
    } else if (event.key === "Enter" && activeMatch !== undefined) {
      event.preventDefault();
      void choose(activeMatch);
    }
  }
</script>

<div class="relative grid content-start gap-1.5">
  {#if chosenName === null}
    <Label for={searchId}>{labels.person}</Label>
    <input
      bind:this={searchInput}
      bind:value={searchedName}
      id={searchId}
      type="text"
      role="combobox"
      aria-expanded={shownMatches.length > 0}
      aria-controls="{searchId}-matches"
      aria-autocomplete="list"
      aria-activedescendant={activeMatch === undefined ? undefined : matchId(activeMatch)}
      autocomplete="off"
      spellcheck="false"
      placeholder={labels.personPlaceholder}
      class="h-9 w-full rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      oninput={() => search(searchPauseMilliseconds)}
      onclick={() => search(0)}
      onblur={close}
      onkeydown={handleKeyDown}
    />
    {#if shownMatches.length > 0}
      <!-- The field keeps the focus while the pointer is used here, a scroll bar included. -->
      <ul
        id="{searchId}-matches"
        role="listbox"
        aria-label={labels.people}
        class="absolute top-full z-10 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        onpointerdown={(event) => event.preventDefault()}
        onmousedown={(event) => event.preventDefault()}
      >
        {#each shownMatches as match, position (match.id)}
          <li
            id={matchId(match)}
            role="option"
            aria-selected={match === activeMatch}
            class="cursor-pointer rounded-md px-2 py-1.5 text-sm wrap-anywhere aria-selected:bg-accent aria-selected:text-accent-foreground"
            onpointerenter={() => (activePosition = position)}
            onclick={() => void choose(match)}
            onkeydown={handleKeyDown}
          >
            {match.name === "" ? labels.unnamedAccount : match.name}
          </li>
        {/each}
      </ul>
    {/if}
    <p class={searchProblem === "" ? "sr-only" : "text-sm text-muted-foreground"} role="status">
      {searchProblem}
    </p>
  {:else}
    <span class="text-sm leading-none font-medium">{labels.person}</span>
    <button
      bind:this={removeButton}
      type="button"
      class="flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-accent px-2.5 text-left text-sm text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      aria-label={labels.removePerson(chosenName)}
      onclick={() => void remove()}
    >
      <span class="truncate">{chosenName}</span>
      <XIcon aria-hidden="true" class="size-4 shrink-0" />
    </button>
  {/if}
</div>
