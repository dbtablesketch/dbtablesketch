<script lang="ts">
  // The Assistant section on a server, with its requests.
  import { messages } from "#lib/i18n/en.ts";
  import { AssistantSettingsClient } from "#lib/server-api/assistant-settings-client.ts";

  import AssistantSection from "./assistant-section.svelte";
  import { AssistantSettingsState } from "./assistant-settings-state.svelte.ts";

  let { onForbidden }: { onForbidden: () => void } = $props();

  const assistantClient = new AssistantSettingsClient(messages.accountPages);
  const assistantState = new AssistantSettingsState(
    {
      readSettings: () => assistantClient.readSettings(),
      saveSettings: (changes) => assistantClient.saveSettings(changes),
      sendTestRequest: () => assistantClient.sendTestRequest(),
      onForbidden: () => onForbidden(),
    },
    messages.accountPages.unexpectedAnswer,
  );
  void assistantState.load();
</script>

<AssistantSection {assistantState} />
