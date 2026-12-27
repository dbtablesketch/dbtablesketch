<script lang="ts">
  // /settings/notifications on a server (AC-06.5). Without email there is nothing to choose, so the page
  // leads to the account's, as the navigation does not list it then.
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { NotificationsClient } from "#lib/server-api/notifications-client.ts";

  import { NotificationSettingsState } from "./notification-settings-state.svelte.ts";
  import NotificationSettings from "./notification-settings.svelte";
  import { serverEmailConfirmation } from "./server-email-confirmation.ts";

  const session = useSettingsSession();
  const notificationsClient = new NotificationsClient(messages.accountPages);
  const settingsState = new NotificationSettingsState({
    readSwitches: () => notificationsClient.readSwitches(),
    changeSwitch: (kind, isOn) => notificationsClient.changeSwitch(kind, isOn),
    onSignedOut: () => void goToSignIn(),
  });
  const confirmationState = serverEmailConfirmation();

  onMount(() => {
    if (!session.isEmailOn) {
      void goto(resolve("/settings/account"), { replaceState: true });
      return;
    }
    void settingsState.load();
    void confirmationState.load();
  });
</script>

<svelte:head>
  <title>
    {messages.settingsPages.notifications} | {messages.settingsPages.title} | {messages.appName}
  </title>
</svelte:head>

{#if session.isEmailOn}
  <NotificationSettings {settingsState} {confirmationState} />
{/if}
