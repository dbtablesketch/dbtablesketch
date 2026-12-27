<script lang="ts">
  // How the mail of a pending invitation stands (TM-09.4), in the lists of a team, a diagram and the
  // instance. Nothing shows with email off, or for an invitation from before there was a status.
  import { invitationMailMessages as labels } from "#lib/i18n/invitation-mail-messages.ts";
  import type { PendingEmailStatus } from "#lib/server-api/invitation-email.ts";

  type Props = { status: PendingEmailStatus; isEmailOn: boolean };

  let { status, isEmailOn }: Props = $props();
</script>

{#if isEmailOn && status !== null}
  <span
    class={[
      "shrink-0 rounded-full border px-2 py-0.5 text-xs leading-4 font-medium",
      status === "not_sent" && "border-destructive/50 text-destructive",
    ]}
    data-email-status={status}
    ><span class="sr-only">{labels.statusPrefix}&nbsp;</span>{labels.statuses[status]}</span
  >
{/if}
