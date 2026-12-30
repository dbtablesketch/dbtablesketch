<script lang="ts">
  // /settings/users on a server (SV-10), for the instance's admins alone: whoever is none is sent to
  // /settings/account, as from /settings/instance.
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { usersMessages } from "#lib/i18n/users-messages.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { UsersClient } from "#lib/server-api/users-client.ts";

  import { InstanceInvitationsState } from "./instance-invitations-state.svelte.ts";
  import type { LeavingPorts } from "./leave-users-page.ts";
  import { UserDeletionState } from "./user-deletion-state.svelte.ts";
  import UsersPage from "./users-page.svelte";
  import { UsersState } from "./users-state.svelte.ts";

  const session = useSettingsSession();
  const usersClient = new UsersClient(messages.accountPages);
  const authClient = new AuthClient(messages.accountPages);
  const isAllowed = session.isAdmin;

  const leavePage = () => void goto(resolve("/settings/account"), { replaceState: true });

  const leavingPorts: LeavingPorts = {
    onSignedOut: () => void goToSignIn(),
    onAdminLost: () => {
      // The navigation loses the admin's pages with it.
      if (session.user !== null) {
        session.user = { ...session.user, role: "member" };
      }
      leavePage();
    },
  };
  const { unexpectedAnswer } = messages.accountPages;

  const usersState = new UsersState(
    {
      ownUserId: session.user?.id ?? "",
      readPage: (searchedText, cursor) => usersClient.readPage(searchedText, cursor),
      setSuspended: (userId, isSuspended) => usersClient.setSuspended(userId, isSuspended),
      setRole: (userId, role) => usersClient.setRole(userId, role),
      removePhoto: (userId) => usersClient.removePhoto(userId),
      ...leavingPorts,
    },
    unexpectedAnswer,
  );
  const invitationsState = new InstanceInvitationsState(
    {
      listInvitations: () => usersClient.listInvitations(),
      invite: (email) => usersClient.invite(email),
      readIsEmailOn: () => authClient.readIsEmailOn(),
      sendInvitationAgain: (invitationId) => usersClient.sendInvitationAgain(invitationId),
      revokeInvitation: (invitationId) => usersClient.revokeInvitation(invitationId),
      ...leavingPorts,
    },
    unexpectedAnswer,
  );
  const deletionState = new UserDeletionState(
    {
      readDeletionOutlook: (userId) => usersClient.readDeletionOutlook(userId),
      deleteUser: (userId, confirmation, newOwnerIds) =>
        usersClient.deleteUser(userId, confirmation, newOwnerIds),
      onUserGone: async () => {
        // The invitation for the person's email goes with the account.
        await Promise.all([usersState.loadAgain(), invitationsState.load()]);
      },
      ...leavingPorts,
    },
    unexpectedAnswer,
  );

  onMount(() => {
    if (!isAllowed) {
      leavePage();
    }
  });
</script>

<svelte:head>
  <title>{usersMessages.heading} | {messages.settingsPages.title} | {messages.appName}</title>
</svelte:head>

{#if isAllowed}
  <UsersPage {usersState} {invitationsState} {deletionState} />
{/if}
