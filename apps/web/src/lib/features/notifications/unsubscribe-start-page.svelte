<script lang="ts">
  // /unsubscribe on a server (AC-06.6), signed out or in: the link says whose emails it is about, not
  // the session. The token leaves the address at once and goes in a request's body only.
  import { resolve } from "$app/paths";

  import LinkReader from "#lib/features/accounts/link-reader.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { NotificationsClient } from "#lib/server-api/notifications-client.ts";

  import UnsubscribePage from "./unsubscribe-page.svelte";
  import { UnsubscribeState } from "./unsubscribe-state.svelte.ts";

  const notificationsClient = new NotificationsClient(messages.accountPages);
  const unsubscribeState = new UnsubscribeState({
    unsubscribe: (token) => notificationsClient.unsubscribe(token),
  });
</script>

<LinkReader page="/unsubscribe" onOpen={(token) => unsubscribeState.open(token)} />

<UnsubscribePage {unsubscribeState} settingsHref={resolve("/settings/notifications")} />
