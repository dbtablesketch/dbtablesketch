<!--
  Who sent the proposal that is reviewed, what it says and what this person may decide about it, above
  the list of its changes (PR-03, PR-07.4). Apply is the review's own.
-->
<script lang="ts">
  import ApplyWithoutLiveDialog from "./apply-without-live-dialog.svelte";
  import type { ProposalsPanelState } from "./proposal.ts";
  import ProposalDecisions from "./proposal-decisions.svelte";
  import { millisecondsUntilNextLook } from "./proposal-expiry.ts";
  import ProposalHead from "./proposal-head.svelte";
  import type { ProposalReader } from "./proposal-rights.ts";

  type Props = { proposals: ProposalsPanelState; reader: ProposalReader };

  let { proposals, reader }: Props = $props();

  const proposal = $derived(proposals.opened?.kind === "ready" ? proposals.opened.proposal : null);
  let now = $state.raw(new Date());
  $effect(() => {
    const timer = setTimeout(
      () => (now = new Date()),
      millisecondsUntilNextLook(proposal === null ? [] : [proposal], now),
    );
    return () => clearTimeout(timer);
  });

  const focusReview = () => document.querySelector<HTMLElement>("[data-change-review]")?.focus();
</script>

<ProposalDecisions {proposals} onFocusStart={focusReview}>
  {#snippet children({ isReopening, reopenProblem, onDecline, onReopen, onDelete })}
    {#if proposal}
      <ProposalHead
        {proposal}
        {reader}
        {now}
        {isReopening}
        problem={reopenProblem}
        versionAddress={(versionId) => proposals.versionAddress(versionId)}
        {onDecline}
        {onReopen}
        {onDelete}
      />
    {/if}
  {/snippet}
</ProposalDecisions>

<ApplyWithoutLiveDialog question={proposals.applyQuestion} />
