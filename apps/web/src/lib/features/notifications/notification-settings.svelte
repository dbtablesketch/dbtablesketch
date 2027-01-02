<script lang="ts">
  // The notifications section (AC-06.5): a switch for each kind of email, and a note while the email is
  // not confirmed, since nothing is sent then. The app and the design preview both show it.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import SettingSwitch from "#lib/features/settings/setting-switch.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { notificationMessages } from "#lib/i18n/notification-messages.ts";
  import { notificationKinds } from "#lib/server-api/notifications-client.ts";

  import type { EmailConfirmationState } from "./email-confirmation-state.svelte.ts";
  import EmailConfirmation from "./email-confirmation.svelte";
  import type { NotificationSettingsState } from "./notification-settings-state.svelte.ts";

  type Props = {
    settingsState: NotificationSettingsState;
    confirmationState: EmailConfirmationState;
  };

  let { settingsState, confirmationState }: Props = $props();

  const labels = messages.settingsPages;
  const switches = $derived(settingsState.switches);
</script>

<section
  class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="notifications-heading"
>
  <h2 id="notifications-heading" class="text-lg font-semibold tracking-tight">
    {labels.notifications}
  </h2>
  <p class="mt-1 text-sm text-muted-foreground">{notificationMessages.description}</p>
  <div class="mt-6 grid max-w-md grid-cols-[minmax(0,1fr)] gap-6">
    <EmailConfirmation {confirmationState} />
    {#if settingsState.problem}
      <FormProblem lines={[settingsState.problem]} />
    {/if}
    {#if switches !== null}
      {#each notificationKinds as kind (kind)}
        <SettingSwitch
          id={kind}
          settingKey={kind}
          label={notificationMessages.kinds[kind].label}
          hint={notificationMessages.kinds[kind].hint}
          bind:isOn={() => switches[kind], (isOn) => void settingsState.change(kind, isOn)}
        />
      {/each}
      <p class="text-sm text-muted-foreground" role="status" data-testid="notifications-saved">
        {settingsState.isSavedNoticeShown ? notificationMessages.saved : ""}
      </p>
    {:else if settingsState.problem}
      <div>
        <Button variant="outline" onclick={() => void settingsState.load()}
          >{labels.tryAgain}</Button
        >
      </div>
    {:else}
      <p class="text-sm text-muted-foreground" role="status">{labels.loading}</p>
    {/if}
  </div>
</section>
