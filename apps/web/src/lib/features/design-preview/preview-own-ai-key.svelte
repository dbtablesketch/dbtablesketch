<script lang="ts">
  // The AI section of a person's settings in the design preview (AI-13): the app's own section and state
  // on a sample key.
  import { resolve } from "$app/paths";

  import OwnKeySection from "#lib/features/assistant-settings/own-key-section.svelte";
  import { OwnKeyState } from "#lib/features/assistant-settings/own-key-state.svelte.ts";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import { previewOwnKeyPorts } from "./preview-own-ai-key.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const keyState = new OwnKeyState(
    previewOwnKeyPorts(openedView),
    messages.accountPages.unexpectedAnswer,
  );
  void openView();

  async function openView() {
    await keyState.load();
    if (openedView.startsWith("test-")) {
      await keyState.sendTest();
    }
  }

  const sections = [
    {
      href: resolve("/design-preview/own-ai-key/[[state]]", { state: openedView }),
      label: messages.settingsPages.account,
      isCurrent: true,
    },
  ];
</script>

<SettingsFrame {sections}>
  <OwnKeySection {keyState} />
</SettingsFrame>
