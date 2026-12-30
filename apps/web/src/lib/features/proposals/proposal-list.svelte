<!-- The list of proposals (PR-02.1): Open and Closed, the newest first, a page at a time. -->
<script lang="ts">
  import GitPullRequestArrowIcon from "@lucide/svelte/icons/git-pull-request-arrow";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { tabIndexAfterKey } from "#lib/components/tab-keys.ts";
  import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

  import type { ProposalListName, ProposalsPanelState } from "./proposal.ts";
  import ProposalListRow from "./proposal-list-row.svelte";
  import { proposalStateAt } from "./proposal-expiry.ts";

  type Props = {
    proposals: ProposalsPanelState;
    now: Date;
    onOpen: (proposalId: string) => void;
  };

  let { proposals, now, onOpen }: Props = $props();

  const listNames: ProposalListName[] = ["open", "closed"];
  const { list, listName } = $derived(proposals);
  /** One that expires while the list shows is closed from then on (PR-06.1). */
  const listed = $derived(
    list.kind !== "ready"
      ? []
      : listName === "closed"
        ? list.proposals
        : list.proposals.filter((proposal) => proposalStateAt(proposal, now) === "open"),
  );
  const hasMore = $derived(list.kind === "ready" && list.hasMore);

  function chooseWithKeyboard(event: KeyboardEvent, index: number) {
    const nextName = listNames[tabIndexAfterKey(event.key, index, listNames.length) ?? -1];
    if (nextName !== undefined) {
      // The arrow keys would also move what is selected on the canvas.
      event.preventDefault();
      event.stopPropagation();
      proposals.showListOf(nextName);
      document.getElementById(`proposals-${nextName}-tab`)?.focus();
    }
  }

  /** The button goes away with the problem, and the focus stays in the panel. */
  function readAgain() {
    proposals.readAgain();
    document.getElementById(`proposals-${listName}-tab`)?.focus();
  }

  /** The button goes away with the last page, and the focus goes to the first row that came. */
  async function showMore() {
    if (proposals.isReadingMore) {
      return;
    }
    const lastBefore = listed.at(-1)?.id;
    await proposals.showMore();
    await tick();
    if (document.activeElement === document.body) {
      const firstNew = listed[listed.findIndex(({ id }) => id === lastBefore) + 1];
      document.getElementById(`proposal-row-${firstNew?.id ?? lastBefore}`)?.focus();
    }
  }
</script>

{#snippet problemWithTryAgain(problem: string, onTryAgain: () => void)}
  <div role="alert" class="flex flex-col items-center gap-2 text-center text-sm">
    <p class="wrap-anywhere text-destructive">{problem}</p>
    <Button variant="outline" size="sm" onclick={onTryAgain}>{proposalMessages.tryAgain}</Button>
  </div>
{/snippet}

<div class="flex h-full min-h-0 flex-col" data-proposal-list>
  <div class="shrink-0 border-b p-2">
    <div
      role="tablist"
      aria-label={proposalMessages.lists}
      class="grid grid-cols-2 gap-1 rounded-md bg-muted p-0.5"
    >
      {#each listNames as name, index (name)}
        {@const isActive = listName === name}
        <button
          type="button"
          role="tab"
          id="proposals-{name}-tab"
          data-proposals-focus={isActive ? "" : undefined}
          aria-selected={isActive}
          aria-controls="proposals-list"
          tabindex={isActive ? 0 : -1}
          class="rounded-sm px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm"
          onclick={() => proposals.showListOf(name)}
          onkeydown={(event) => chooseWithKeyboard(event, index)}
        >
          {proposalMessages[name]}
        </button>
      {/each}
    </div>
  </div>

  {#if proposals.listProblem !== null}
    <div
      role="status"
      class="flex shrink-0 items-center gap-2 border-b px-3 py-2 text-xs"
      data-list-problem
    >
      <p class="min-w-0 flex-1 wrap-anywhere text-muted-foreground">
        {proposalMessages.notUpToDate}
        {proposals.listProblem}
      </p>
      <Button variant="outline" size="xs" onclick={readAgain}>{proposalMessages.tryAgain}</Button>
    </div>
  {/if}

  <div
    role="tabpanel"
    id="proposals-list"
    aria-labelledby="proposals-{listName}-tab"
    aria-busy={list.kind === "loading" || proposals.isReadingMore}
    class="min-h-0 flex-1 overflow-y-auto"
  >
    {#if listed.length > 0}
      <ul class="flex flex-col gap-0.5 p-2">
        {#each listed as proposal (proposal.id)}
          <ProposalListRow {proposal} {now} onOpen={() => onOpen(proposal.id)} />
        {/each}
      </ul>
    {:else if !hasMore}
      <div class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        {#if list.kind === "failed"}
          {@render problemWithTryAgain(list.problem, () => proposals.readAgain())}
        {:else if list.kind === "loading"}
          <p role="status" class="text-sm text-muted-foreground">{proposalMessages.loading}</p>
        {:else}
          <GitPullRequestArrowIcon aria-hidden="true" class="size-6 text-muted-foreground" />
          {#if proposals.hasNone}
            <p class="text-sm">{proposalMessages.noneYet}</p>
            <p class="text-xs text-muted-foreground">{proposalMessages.noneYetHint}</p>
          {:else}
            <p class="text-sm text-muted-foreground">
              {listName === "open" ? proposalMessages.noOpen : proposalMessages.noClosed}
            </p>
          {/if}
        {/if}
      </div>
    {/if}
    {#if hasMore}
      <div class="flex justify-center px-2 pb-3">
        {#if proposals.moreProblem !== null}
          {@render problemWithTryAgain(proposals.moreProblem, () => void showMore())}
        {:else}
          <!-- Not `disabled`, which would take the focus from it. -->
          <Button
            variant="outline"
            size="sm"
            class="aria-disabled:pointer-events-none aria-disabled:opacity-50"
            aria-disabled={proposals.isReadingMore}
            onclick={() => void showMore()}
          >
            {proposalMessages.showMore}
          </Button>
        {/if}
      </div>
    {/if}
  </div>
</div>
