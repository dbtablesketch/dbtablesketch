<script lang="ts">
  // The page a confirmation link opens (AC-06.1), in the app and in the design preview.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AccountPageFrame from "#lib/features/accounts/account-page-frame.svelte";
  import AccountPageLink from "#lib/features/accounts/account-page-link.svelte";
  import AccountPageOutcome from "#lib/features/accounts/account-page-outcome.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { notificationMessages } from "#lib/i18n/notification-messages.ts";

  import type { ConfirmEmailState } from "./confirm-email-state.svelte.ts";

  type Props = {
    confirmEmailState: ConfirmEmailState;
    /** The sign-in page, which leads back here. */
    signInHref: string;
    accountHref: string;
    appHref: string;
  };

  let { confirmEmailState, signInHref, accountHref, appHref }: Props = $props();

  const labels = notificationMessages.confirmPage;
  const view = $derived(confirmEmailState.view);
</script>

<AccountPageFrame title={labels.title} description="">
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 break-words" data-confirm-email-view={view.kind}>
    {#if view.kind === "confirming"}
      <p class="text-sm text-muted-foreground" role="status">{labels.confirming}</p>
    {:else if view.kind === "signed-out"}
      <AccountPageOutcome text={labels.signInFirst} />
      <Button class="w-full" href={signInHref}>{messages.accountPages.signIn}</Button>
    {:else if view.kind === "confirmed"}
      <AccountPageOutcome text={notificationMessages.confirmation.confirmed(view.email)} />
      <Button class="w-full" href={appHref}>{messages.invitationPage.openApp}</Button>
    {:else if view.kind === "failed"}
      <FormProblem lines={[labels.failed, view.reason]} />
      <Button variant="outline" class="w-full" onclick={() => void confirmEmailState.tryAgain()}
        >{messages.invitationPage.tryAgain}</Button
      >
    {:else if view.kind === "not-working"}
      <AccountPageOutcome text={labels.notWorking(view.email)} />
      <Button
        variant="outline"
        class="w-full"
        onclick={() => void confirmEmailState.useOtherAccount()}>{labels.useOtherAccount}</Button
      >
      <AccountPageLink href={accountHref} label={labels.openAccountSettings} />
    {:else}
      <AccountPageOutcome text={labels.linkMissing} />
      <AccountPageLink href={accountHref} label={labels.openAccountSettings} />
    {/if}
  </div>
</AccountPageFrame>
