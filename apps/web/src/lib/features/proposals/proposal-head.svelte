<!--
  One proposal without its changes (PR-02): its texts, who sent it, who closed it and why, and what this
  person may do with it. It stands in the panel and in the review. Apply is not here: the review has it
  (PR-07.3).
-->
<script lang="ts">
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import PersonAvatar from "#lib/components/person-avatar.svelte";
  import MessageTime from "#lib/features/discussions/message-time.svelte";
  import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

  import type { Proposal } from "./proposal.ts";
  import { canDecide, canDeleteProposal, type ProposalReader } from "./proposal-rights.ts";
  import ProposalSender from "./proposal-sender.svelte";
  import ProposalStateLine from "./proposal-state-line.svelte";
  import { proposalStateAt } from "./proposal-expiry.ts";

  type Props = {
    proposal: Proposal;
    reader: ProposalReader;
    now: Date;
    isReopening: boolean;
    /** Why it could not be reopened or shown. */
    problem: string | null;
    /** The address of a version's preview. */
    versionAddress: (versionId: string) => string;
    /** Opens its review; left out in the review itself. */
    onReview?: () => void;
    onDecline: () => void;
    onReopen: () => void;
    onDelete: () => void;
  };

  let {
    proposal,
    reader,
    now,
    isReopening,
    problem,
    versionAddress,
    onReview,
    onDecline,
    onReopen,
    onDelete,
  }: Props = $props();

  const state = $derived(proposalStateAt(proposal, now));
  const mayDecide = $derived(canDecide(reader));
  const mayDelete = $derived(canDeleteProposal(reader, proposal));
</script>

<div class="flex flex-col gap-3 p-3" data-proposal-head={proposal.id}>
  <div class="flex flex-col gap-1">
    <h2
      dir="auto"
      class="text-sm font-medium wrap-anywhere whitespace-pre-wrap"
      data-proposal-title
    >
      {proposal.title}
    </h2>
    <ProposalSender {proposal} {now} />
    <!-- On the page before and after a decision, so that the new state is read out. -->
    <div role="status"><ProposalStateLine {proposal} {now} /></div>
    {#if state === "applied" || state === "declined"}
      <div class="flex items-center gap-2" data-proposal-closer>
        <PersonAvatar
          name={proposal.closedBy?.name ?? ""}
          photoAddress={proposal.closedBy?.photoAddress ?? null}
          size="small"
        />
        <p
          class="min-w-0 flex-1 text-xs wrap-anywhere text-muted-foreground"
          data-proposal-closed-by
        >
          {proposalMessages.closedBy[state]}
          <bdi>{proposal.closedBy?.name ?? proposalMessages.deletedAccount}</bdi>
          {#if proposal.closedAt !== null}
            · <MessageTime at={proposal.closedAt} {now} />
          {/if}
        </p>
      </div>
      {#if state === "applied" && proposal.appliedVersionId !== undefined}
        <p class="text-xs text-muted-foreground" data-proposal-version>
          {#if proposal.appliedVersionId === null}
            {proposalMessages.versionDeleted}
          {:else}
            <!-- A tab of its own, as Open preview in History, so the diagram stays open. -->
            <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
            <a
              href={versionAddress(proposal.appliedVersionId)}
              target="_blank"
              rel="noopener"
              class="text-blueprint underline underline-offset-4"
              >{proposalMessages.versionPreview}</a
            >
            <!-- eslint-enable svelte/no-navigation-without-resolve -->
          {/if}
        </p>
      {/if}
    {:else if state === "expired"}
      <p class="text-xs text-muted-foreground" data-proposal-closed-by>
        {proposalMessages.nobodyDecided} · <MessageTime at={proposal.expiresAt} {now} />
      </p>
    {/if}
  </div>

  {#if state === "declined" && proposal.declineReason !== null}
    <div class="flex flex-col gap-0.5 rounded-md border px-2.5 py-2">
      <h3 class="text-xs font-medium text-muted-foreground">{proposalMessages.declineReason}</h3>
      <p dir="auto" class="text-sm wrap-anywhere whitespace-pre-wrap" data-proposal-decline-reason>
        {proposal.declineReason}
      </p>
    </div>
  {/if}
  {#if proposal.message !== null}
    <p dir="auto" class="text-sm wrap-anywhere whitespace-pre-wrap" data-proposal-message>
      {proposal.message}
    </p>
  {/if}

  {#if onReview || mayDecide || mayDelete}
    <div class="flex flex-wrap gap-1.5">
      {#if onReview}
        <Button size="sm" onclick={onReview}>{proposalMessages.review}</Button>
      {/if}
      {#if mayDecide && state === "open"}
        <Button variant="outline" size="sm" data-proposal-question="decline" onclick={onDecline}>
          {proposalMessages.decline}
        </Button>
      {:else if mayDecide}
        <!-- Not `disabled`, which would take the focus from it. -->
        <Button
          variant="outline"
          size="sm"
          class="aria-disabled:pointer-events-none aria-disabled:opacity-50"
          aria-disabled={isReopening}
          onclick={onReopen}
        >
          {proposalMessages.reopen}
        </Button>
      {/if}
      {#if mayDelete}
        <Button
          variant="ghost"
          size="sm"
          class="text-muted-foreground"
          data-proposal-question="delete"
          onclick={onDelete}
        >
          {proposalMessages.delete}
        </Button>
      {/if}
    </div>
  {/if}
  {#if !mayDecide && state === "open"}
    <p class="text-xs text-muted-foreground">{proposalMessages.whoDecides}</p>
  {/if}
  {#if problem !== null}
    <p role="alert" class="text-xs wrap-anywhere text-destructive">{problem}</p>
  {/if}
</div>
