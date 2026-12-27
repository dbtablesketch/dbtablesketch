<script lang="ts">
  // The Email section in the design preview: the app's own section and state on a sample mail server.
  import { resolve } from "$app/paths";

  import EmailSection from "#lib/features/settings/email-section.svelte";
  import { EmailSettingsState } from "#lib/features/settings/email-settings-state.svelte.ts";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import { previewEmailPorts } from "./preview-email.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const emailState = new EmailSettingsState(
    previewEmailPorts(openedView),
    messages.accountPages.unexpectedAnswer,
  );
  void openView();

  async function openView() {
    await emailState.load();
    if (openedView.startsWith("test-")) {
      await emailState.sendTest();
    }
  }

  const sections = [
    {
      href: resolve("/design-preview/email/[[state]]", { state: "off" }),
      label: messages.settingsPages.instance,
      isCurrent: true,
    },
  ];
</script>

<SettingsFrame {sections}>
  <EmailSection {emailState} />
</SettingsFrame>
