<script lang="ts">
  // The Assistant section in the design preview: the app's own section and state on a sample provider.
  import { resolve } from "$app/paths";

  import AssistantSection from "#lib/features/assistant-settings/assistant-section.svelte";
  import { AssistantSettingsState } from "#lib/features/assistant-settings/assistant-settings-state.svelte.ts";
  import { OwnKeyRulesState } from "#lib/features/assistant-settings/own-key-rules-state.svelte.ts";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import { previewAssistantPorts, previewOwnKeyRulesPorts } from "./preview-assistant-settings.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const assistantState = new AssistantSettingsState(
    previewAssistantPorts(openedView),
    messages.accountPages.unexpectedAnswer,
  );
  const rulesPorts = previewOwnKeyRulesPorts(openedView);
  const ownKeyRules =
    rulesPorts && new OwnKeyRulesState(rulesPorts, messages.accountPages.unexpectedAnswer);
  void openView();

  async function openView() {
    await Promise.all([assistantState.load(), ownKeyRules?.load()]);
    if (openedView.startsWith("test-")) {
      await assistantState.sendTest();
    }
  }

  const sections = [
    {
      href: resolve("/design-preview/assistant/[[state]]", { state: "off" }),
      label: messages.settingsPages.instance,
      isCurrent: true,
    },
  ];
</script>

<SettingsFrame {sections}>
  <div class="grid gap-6">
    <AssistantSection {assistantState} {ownKeyRules} />
  </div>
</SettingsFrame>
