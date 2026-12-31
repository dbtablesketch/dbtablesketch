<!--
  Who sent a proposal, through what and when: "Raihan, through the API · 5 minutes ago". A program sent it
  with the person's token, so the person's photo does not stand here.
-->
<script lang="ts">
  import MessageTime from "#lib/features/discussions/message-time.svelte";
  import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

  import type { Proposal } from "./proposal.ts";

  let { proposal, now }: { proposal: Proposal; now: Date } = $props();
</script>

<span class="text-xs wrap-anywhere text-muted-foreground" data-proposal-sender>
  <bdi>{proposal.sentBy?.name ?? proposalMessages.deletedAccount}</bdi>, {proposalMessages
    .sentThrough[proposal.sentThrough]} · <MessageTime at={proposal.createdAt} {now} />
</span>
