<script lang="ts">
  // Whether the account's email is confirmed, with Send confirmation while it is not (AC-06.1).
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { notificationMessages } from "#lib/i18n/notification-messages.ts";

  import type { EmailConfirmationState } from "./email-confirmation-state.svelte.ts";

  type Props = {
    confirmationState: EmailConfirmationState;
    /** Whether a confirmed email is said to be confirmed; otherwise nothing shows then. */
    isConfirmedShown?: boolean;
  };

  let { confirmationState, isConfirmedShown = false }: Props = $props();

  const labels = notificationMessages.confirmation;
  const account = $derived(confirmationState.account);
</script>

{#if account?.email_confirmed}
  {#if isConfirmedShown}
    <p
      class="flex gap-1.5 text-sm text-muted-foreground"
      data-testid="email-confirmation"
      data-is-confirmed="true"
    >
      <CircleCheckIcon aria-hidden="true" class="mt-0.5 size-4 shrink-0" />
      <span class="min-w-0 break-words">{labels.confirmed(account.email)}</span>
    </p>
  {/if}
{:else if account !== null}
  <div
    class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-md border p-3 text-sm"
    data-testid="email-confirmation"
    data-is-confirmed="false"
  >
    <div class="break-words">
      <p>{labels.notConfirmed(account.email)}</p>
      <!-- There while it is empty, so a screen reader reads what appears in it. -->
      <p role="status">
        {#if confirmationState.isSent}
          <span class="mt-3 block">{labels.sent(account.email)}</span>
        {/if}
      </p>
    </div>
    {#if confirmationState.problem}
      <FormProblem lines={confirmationState.problem} />
    {/if}
    <div>
      <!-- Not disabled while it sends, which would take the focus from it; a second press does nothing. -->
      <Button
        variant="outline"
        size="sm"
        aria-busy={confirmationState.isSending}
        onclick={() => void confirmationState.send()}
      >
        {#if confirmationState.isSending}
          <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.sending}
        {:else}
          {confirmationState.isSent ? labels.sendAgain : labels.send}
        {/if}
      </Button>
    </div>
  </div>
{/if}
