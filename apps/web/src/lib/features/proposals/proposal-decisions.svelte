<!--
  What a person decides about the opened proposal: the question before it is declined or deleted, and
  what went wrong when it was reopened. The panel and the review of the proposal wrap what they show in
  it. It stays while a proposal goes, so that the focus is taken care of after a deletion.
-->
<script lang="ts">
  import { tick, type Snippet } from "svelte";

  import DecideProposalDialog from "./decide-proposal-dialog.svelte";
  import type { ProposalQuestion, ProposalsPanelState } from "./proposal.ts";

  type Decisions = {
    isReopening: boolean;
    /** Why it could not be reopened. */
    reopenProblem: string | null;
    onDecline: () => void;
    onReopen: () => void;
    onDelete: () => void;
  };

  type Props = {
    proposals: ProposalsPanelState;
    /** Focuses where a person goes on when the button they used is gone. */
    onFocusStart: () => void;
    children: Snippet<[Decisions]>;
  };

  let { proposals, onFocusStart, children }: Props = $props();

  let content = $state<HTMLElement | null>(null);
  let question = $state<ProposalQuestion>("decline");
  let isAsking = $state(false);
  let isReopening = $state(false);
  /** Said of the proposal it is about only. */
  let failedReopening = $state.raw<{ proposalId: string; problem: string } | null>(null);
  const reopenProblem = $derived(
    failedReopening !== null && failedReopening.proposalId === proposals.opened?.id
      ? failedReopening.problem
      : null,
  );

  function ask(asked: ProposalQuestion) {
    failedReopening = null;
    question = asked;
    isAsking = true;
  }

  /** The button that asked is gone once the answer was yes. */
  function focusAfterQuestion() {
    const askingButton = content?.querySelector<HTMLElement>(
      `[data-proposal-question="${question}"]`,
    );
    if (askingButton) {
      askingButton.focus();
    } else {
      onFocusStart();
    }
  }

  async function reopen() {
    const proposalId = proposals.opened?.id;
    if (isReopening || proposalId === undefined) {
      return;
    }
    isReopening = true;
    failedReopening = null;
    const problem = await proposals.reopen();
    isReopening = false;
    // Another one may be open by now.
    if (proposals.opened?.id !== proposalId) {
      return;
    }
    failedReopening = problem === null ? null : { proposalId, problem };
    await tick();
    if (document.activeElement === document.body) {
      onFocusStart();
    }
  }
</script>

<div bind:this={content} class="contents">
  {@render children({
    isReopening,
    reopenProblem,
    onDecline: () => ask("decline"),
    onReopen: () => void reopen(),
    onDelete: () => ask("delete"),
  })}
</div>

<DecideProposalDialog
  isOpen={isAsking}
  {question}
  onDecline={(reason) => proposals.decline(reason)}
  onDelete={() => proposals.delete()}
  onClose={() => (isAsking = false)}
  onReturnFocus={focusAfterQuestion}
/>
