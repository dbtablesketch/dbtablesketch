<script lang="ts">
  // The Single sign-on section on a server, with its requests.
  import { SingleSignOnSettingsState } from "#lib/features/settings/single-sign-on-settings-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { SingleSignOnClient } from "#lib/server-api/single-sign-on-client.ts";

  import SingleSignOnSection from "./single-sign-on-section.svelte";

  let { onForbidden }: { onForbidden: () => void } = $props();

  const singleSignOnClient = new SingleSignOnClient(messages.accountPages);
  const singleSignOnState = new SingleSignOnSettingsState(
    {
      readSettings: () => singleSignOnClient.readSettings(),
      saveSettings: (changes) => singleSignOnClient.saveSettings(changes),
      onForbidden: () => onForbidden(),
    },
    messages.accountPages.unexpectedAnswer,
  );
  void singleSignOnState.load();
</script>

<SingleSignOnSection {singleSignOnState} />
