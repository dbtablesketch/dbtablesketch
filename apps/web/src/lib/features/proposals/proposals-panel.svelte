<!--
  The right panel's Proposals tab (PR-02): the list, or one proposal. It takes the state behind it, so
  the design preview and the editor share it.
-->
<script lang="ts">
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import { tick, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

  import DecideProposalDialog from "./decide-proposal-dialog.svelte";
  import type { ProposalQuestion, ProposalsPanelState } from "./proposal.ts";
  import ProposalHead from "./proposal-head.svelte";
  import ProposalList from "./proposal-list.svelte";
  import type { ProposalReader, ProposalsEnd } from "./proposal-rights.ts";
  import { millisecondsUntilNextLook } from "./proposal-expiry.ts";

  type Props = {
    proposals: ProposalsPanelState;
    reader: ProposalReader;
    /** Why nothing is read or decided here any more; what was read stays. */
    end?: ProposalsEnd | null;
  };

  let { proposals, reader, end = null }: Props = $props();

  /** The times are told from here. */
  let now = $state.raw(new Date());
  const shownProposals = $derived.by(() => {
    const { opened, list } = proposals;
    if (opened !== null) {
      return opened.kind === "ready" ? [opened.proposal] : [];
    }
    return list.kind === "ready" ? list.proposals : [];
  });
  // Also when the next one expires, which no message tells (PR-06.1).
  $effect(() => {
    const timer = setTimeout(
      () => (now = new Date()),
      millisecondsUntilNextLook(shownProposals, now),
    );
    return () => clearTimeout(timer);
  });

  let panel = $state<HTMLElement | null>(null);
  let question = $state<ProposalQuestion>("decline");
  let isAsking = $state(false);
  let isReopening = $state(false);
  let reopenProblem = $state<string | null>(null);

  const focusStart = () => panel?.querySelector<HTMLElement>("[data-proposals-focus]")?.focus();

  $effect(() => {
    if (proposals.isFocusWanted) {
      untrack(() => (proposals.isFocusWanted = false));
      void tick().then(focusStart);
    }
  });

  async function open(proposalId: string) {
    reopenProblem = null;
    proposals.open(proposalId);
    await tick();
    focusStart();
  }

  async function goBack() {
    const proposalId = proposals.opened?.id;
    proposals.goToList();
    await tick();
    const row = document.getElementById(`proposal-row-${proposalId}`);
    if (row === null) {
      focusStart();
    } else {
      row.focus();
    }
  }

  function ask(asked: ProposalQuestion) {
    reopenProblem = null;
    question = asked;
    isAsking = true;
  }

  /** The button that asked is gone once the answer was yes. */
  function focusAfterQuestion() {
    const askingButton = document.getElementById(`proposal-${question}`);
    if (askingButton === null) {
      focusStart();
    } else {
      askingButton.focus();
    }
  }

  async function reopen() {
    if (isReopening) {
      return;
    }
    isReopening = true;
    reopenProblem = null;
    const proposalId = proposals.opened?.id;
    const problem = await proposals.reopen();
    isReopening = false;
    // Another one may be open by now.
    if (proposals.opened?.id !== proposalId) {
      return;
    }
    reopenProblem = problem;
    await tick();
    if (document.activeElement === document.body) {
      focusStart();
    }
  }
</script>

<div bind:this={panel} class="flex h-full min-h-0 flex-col" data-proposals-panel>
  {#if end !== null}
    <p role="status" class="shrink-0 border-b px-3 py-2 text-xs" data-proposals-end>
      {proposalMessages.ended[end]}
    </p>
  {/if}
  {#if proposals.opened === null}
    <div class="min-h-0 flex-1">
      <ProposalList {proposals} {now} onOpen={(proposalId) => void open(proposalId)} />
    </div>
  {:else}
    {@const { opened } = proposals}
    <div class="flex min-h-0 flex-1 flex-col">
      <div class="shrink-0 border-b p-2">
        <Button variant="ghost" size="sm" onclick={() => void goBack()} data-proposals-focus>
          <ArrowLeftIcon aria-hidden="true" />{proposalMessages.back}
        </Button>
      </div>
      {#if opened.kind === "ready"}
        <!-- It scrolls, so the keyboard has to reach it, also where it has no button. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          role="group"
          aria-label={opened.proposal.title}
          tabindex="0"
          class="min-h-0 flex-1 overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <ProposalHead
            proposal={opened.proposal}
            {reader}
            {now}
            {isReopening}
            problem={reopenProblem}
            onDecline={() => ask("decline")}
            onReopen={() => void reopen()}
            onDelete={() => ask("delete")}
          />
        </div>
      {:else}
        <div class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm">
          {#if opened.kind === "failed"}
            <p role="alert" class="wrap-anywhere text-destructive">{opened.problem}</p>
            <Button variant="outline" size="sm" onclick={() => proposals.readAgain()}>
              {proposalMessages.tryAgain}
            </Button>
          {:else}
            <p role="status" class="text-muted-foreground">
              {opened.kind === "gone" ? proposalMessages.gone : proposalMessages.loadingProposal}
            </p>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>

<DecideProposalDialog
  isOpen={isAsking}
  {question}
  onDecline={(reason) => proposals.decline(reason)}
  onDelete={() => proposals.delete()}
  onClose={() => (isAsking = false)}
  onReturnFocus={focusAfterQuestion}
/>
