<script lang="ts">
  // The Single sign-on section in the design preview: the app's own section and state on a sample
  // provider.
  import { resolve } from "$app/paths";

  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import SingleSignOnSection from "#lib/features/settings/single-sign-on-section.svelte";
  import { SingleSignOnSettingsState } from "#lib/features/settings/single-sign-on-settings-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { previewSingleSignOnEdits, previewSingleSignOnPorts } from "./preview-single-sign-on.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const singleSignOnState = new SingleSignOnSettingsState(
    previewSingleSignOnPorts(openedView),
    messages.accountPages.unexpectedAnswer,
  );
  void openView();

  async function openView() {
    await singleSignOnState.load();
    if (openedView === "turning-passwords-off") {
      singleSignOnState.form.isPasswordSignInOn = false;
      await singleSignOnState.save();
    }
    const edits = previewSingleSignOnEdits[openedView];
    if (edits !== undefined) {
      Object.assign(singleSignOnState.form, edits);
      await singleSignOnState.save();
    }
  }

  const sections = [
    {
      href: resolve("/design-preview/single-sign-on/[[state]]", { state: "off" }),
      label: messages.settingsPages.instance,
      isCurrent: true,
    },
  ];
</script>

<SettingsFrame {sections}>
  <SingleSignOnSection {singleSignOnState} />
</SettingsFrame>
