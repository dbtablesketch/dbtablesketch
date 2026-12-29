<script lang="ts">
  // The Assistant section in the design preview: the app's own section and state on a sample provider.
  import { resolve } from "$app/paths";

  import AssistantSection from "#lib/features/assistant-settings/assistant-section.svelte";
  import { AssistantSettingsState } from "#lib/features/assistant-settings/assistant-settings-state.svelte.ts";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import { previewAssistantPorts } from "./preview-assistant-settings.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const assistantState = new AssistantSettingsState(
    previewAssistantPorts(openedView),
    messages.accountPages.unexpectedAnswer,
  );
  void openView();

  async function openView() {
    await assistantState.load();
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
  <AssistantSection {assistantState} />
</SettingsFrame>
