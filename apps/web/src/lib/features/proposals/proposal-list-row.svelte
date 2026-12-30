<!-- A proposal in the list (PR-02.1): its title, who sent it, through what and when, and its state. -->
<script lang="ts">
  import type { Proposal } from "./proposal.ts";
  import ProposalSender from "./proposal-sender.svelte";
  import ProposalStateLine from "./proposal-state-line.svelte";

  type Props = {
    proposal: Proposal;
    now: Date;
    /** Whether Tab stops here: the whole list is one stop (PR-02.5). */
    isTabStop: boolean;
    onOpen: () => void;
    onFocus: () => void;
    onKeyDown: (event: KeyboardEvent) => void;
  };

  let { proposal, now, isTabStop, onOpen, onFocus, onKeyDown }: Props = $props();
</script>

<li data-proposal-row={proposal.id}>
  <button
    type="button"
    id="proposal-row-{proposal.id}"
    tabindex={isTabStop ? 0 : -1}
    class="flex w-full flex-col gap-1 rounded-md px-2.5 py-2 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    onclick={onOpen}
    onfocus={onFocus}
    onkeydown={onKeyDown}
  >
    <span
      dir="auto"
      class="line-clamp-2 w-full text-sm font-medium wrap-anywhere whitespace-pre-wrap"
      data-proposal-title>{proposal.title}</span
    >
    <ProposalSender {proposal} {now} />
    <ProposalStateLine {proposal} {now} />
  </button>
</li>
