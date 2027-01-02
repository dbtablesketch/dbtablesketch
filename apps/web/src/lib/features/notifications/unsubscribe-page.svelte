<script lang="ts">
  // The page the last link of a notification opens (AC-06.6), in the app and in the design preview.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AccountPageFrame from "#lib/features/accounts/account-page-frame.svelte";
  import AccountPageLink from "#lib/features/accounts/account-page-link.svelte";
  import AccountPageOutcome from "#lib/features/accounts/account-page-outcome.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { notificationMessages } from "#lib/i18n/notification-messages.ts";

  import type { UnsubscribeState } from "./unsubscribe-state.svelte.ts";

  type Props = {
    unsubscribeState: UnsubscribeState;
    settingsHref: string;
  };

  let { unsubscribeState, settingsHref }: Props = $props();

  const labels = notificationMessages.unsubscribePage;
  const view = $derived(unsubscribeState.view);
</script>

<AccountPageFrame title={labels.title} description="">
  <div class="grid gap-4">
    {#if view.step === "question"}
      <p class="text-sm">{notificationMessages.kinds[view.kind].question}</p>
      {#if unsubscribeState.problem}
        <FormProblem lines={[unsubscribeState.problem]} />
      {/if}
      <Button
        class="w-full"
        aria-busy={unsubscribeState.isTurningOff}
        onclick={() => void unsubscribeState.turnOff()}
      >
        {#if unsubscribeState.isTurningOff}
          <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.turningOff}
        {:else}
          {labels.turnOff}
        {/if}
      </Button>
    {:else if view.step === "stopped"}
      <AccountPageOutcome text={notificationMessages.kinds[view.kind].stopped} />
    {:else if view.step === "link-missing"}
      <AccountPageOutcome text={labels.linkMissing} />
    {:else if view.step === "link-not-working"}
      <AccountPageOutcome text={labels.notWorking} />
    {/if}
    <AccountPageLink href={settingsHref} label={labels.openSettings} />
  </div>
</AccountPageFrame>
