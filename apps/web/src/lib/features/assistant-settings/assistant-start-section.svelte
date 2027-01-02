<script lang="ts">
  // The Assistant section on a server and what the admin decides about people's own keys (AI-13.5), with
  // their requests.
  import { messages } from "#lib/i18n/en.ts";
  import { AssistantSettingsClient } from "#lib/server-api/assistant-settings-client.ts";
  import { OwnKeyRulesClient } from "#lib/server-api/own-key-rules-client.ts";

  import AssistantSection from "./assistant-section.svelte";
  import { AssistantSettingsState } from "./assistant-settings-state.svelte.ts";
  import { OwnKeyRulesState } from "./own-key-rules-state.svelte.ts";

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
  const rulesClient = new OwnKeyRulesClient(messages.accountPages);
  const ownKeyRules = new OwnKeyRulesState(
    {
      readRules: () => rulesClient.readRules(),
      saveRules: (changes) => rulesClient.saveRules(changes),
    },
    messages.accountPages.unexpectedAnswer,
  );
  void assistantState.load();
  void ownKeyRules.load();
</script>

<AssistantSection {assistantState} {ownKeyRules} />
