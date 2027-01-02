<script lang="ts">
  // The accounts of an instance in the design preview (SV-10): the app's own page and state on sample
  // accounts.
  import { onMount } from "svelte";

  import { resolve } from "$app/paths";

  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { InstanceInvitationsState } from "#lib/features/users/instance-invitations-state.svelte.ts";
  import { UserDeletionState } from "#lib/features/users/user-deletion-state.svelte.ts";
  import UsersPage from "#lib/features/users/users-page.svelte";
  import { UsersState } from "#lib/features/users/users-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { usersMessages } from "#lib/i18n/users-messages.ts";

  import {
    previewDeletionOf,
    previewQuestionOf,
    previewUsersPorts,
    type PreviewUsersView,
  } from "./preview-users.ts";

  let { viewName }: { viewName: PreviewUsersView } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const ports = previewUsersPorts(openedView);
  const { unexpectedAnswer } = messages.accountPages;
  const usersState = new UsersState(ports.usersPorts, unexpectedAnswer);
  const invitationsState = new InstanceInvitationsState(ports.invitationsPorts, unexpectedAnswer);
  const deletionState = new UserDeletionState(
    { ...ports.deletionPorts, onUserGone: () => usersState.loadAgain() },
    unexpectedAnswer,
  );

  onMount(async () => {
    const question = previewQuestionOf(openedView);
    if (question !== null) {
      usersState.ask(question.user, question.change);
      if (openedView === "refused") {
        await usersState.answerQuestion();
      }
    }
    const userToDelete = previewDeletionOf(openedView);
    if (userToDelete !== null) {
      await deletionState.open(userToDelete);
      if (openedView === "delete-refused") {
        deletionState.confirmation = userToDelete.email;
        await deletionState.deleteUser();
      }
    }
    const hasLink = ["invitation-link", "email-queued", "email-not-sent"].includes(openedView);
    if (hasLink || openedView === "invite" || openedView === "email-invite") {
      invitationsState.openDialog();
      if (hasLink) {
        await invitationsState.invite("fred@example.com");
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
  <UsersPage {usersState} {invitationsState} {deletionState} />
</SettingsFrame>
