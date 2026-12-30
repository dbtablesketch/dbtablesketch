<!-- The state of a proposal as a sign and a word, with the time that is left while it is open. -->
<script lang="ts">
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import CircleDotIcon from "@lucide/svelte/icons/circle-dot";
  import CircleXIcon from "@lucide/svelte/icons/circle-x";
  import ClockAlertIcon from "@lucide/svelte/icons/clock-alert";

  import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

  import type { Proposal } from "./proposal.ts";
  import { proposalStateAt } from "./proposal-expiry.ts";
  import { describeTimeLeft } from "./proposal-time.ts";

  let { proposal, now }: { proposal: Proposal; now: Date } = $props();

  const stateIcons = {
    open: CircleDotIcon,
    applied: CircleCheckIcon,
    declined: CircleXIcon,
    expired: ClockAlertIcon,
  };
  const state = $derived(proposalStateAt(proposal, now));
  const StateIcon = $derived(stateIcons[state]);
</script>

<span class="flex items-center gap-1 text-xs" data-proposal-state={state}>
  <StateIcon
    aria-hidden="true"
    class="size-3.5 shrink-0 {state === 'open' ? 'text-blueprint' : 'text-muted-foreground'}"
  />
  <span class="font-medium">{proposalMessages.states[state]}</span>
  {#if state === "open"}
    <span class="text-muted-foreground">· {describeTimeLeft(proposal.expiresAt, now)}</span>
  {/if}
</span>
