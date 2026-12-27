<script lang="ts">
  // The accounts of an instance in the design preview (SV-10): the app's own page and state on sample
  // accounts.
  import { onMount } from "svelte";

  import { resolve } from "$app/paths";

  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import UsersPage from "#lib/features/users/users-page.svelte";
  import { UsersState } from "#lib/features/users/users-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { usersMessages } from "#lib/i18n/users-messages.ts";

  import { previewQuestionOf, previewUsersPorts, type PreviewUsersView } from "./preview-users.ts";

  let { viewName }: { viewName: PreviewUsersView } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const usersState = new UsersState(
    previewUsersPorts(openedView),
    messages.accountPages.unexpectedAnswer,
  );

  onMount(async () => {
    const question = previewQuestionOf(openedView);
    if (question !== null) {
      usersState.ask(question.user, question.change);
      if (openedView === "refused") {
        await usersState.answerQuestion();
      }
    }
  });

  const sections = [
    {
      href: resolve("/design-preview/teams/[[state]]", { state: "list" }),
      label: messages.teamSettings.teams,
      isCurrent: false,
    },
    {
      href: resolve("/design-preview/email/[[state]]", { state: "off" }),
      label: messages.settingsPages.instance,
      isCurrent: false,
    },
    {
      href: resolve("/design-preview/users/[[state]]", { state: "few" }),
      label: usersMessages.heading,
      isCurrent: true,
    },
    {
      href: resolve("/design-preview/audit/[[state]]", { state: "instance" }),
      label: messages.settingsPages.auditLog,
      isCurrent: false,
    },
  ];
</script>

<SettingsFrame {sections}>
  <UsersPage {usersState} />
</SettingsFrame>
