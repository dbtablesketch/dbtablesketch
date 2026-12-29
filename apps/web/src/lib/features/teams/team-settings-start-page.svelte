<script lang="ts">
  // One team's page on a server, /settings/teams/<team id> (TM-02.6). The route makes it anew for
  // another team.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { singleSignOnMessages } from "#lib/i18n/single-sign-on-messages.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { SingleSignOnClient } from "#lib/server-api/single-sign-on-client.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import { ProviderMembersState } from "./provider-members-state.svelte.ts";
  import ProviderMembers from "./provider-members.svelte";
  import { TeamSettingsState } from "./team-settings-state.svelte.ts";
  import TeamSettings from "./team-settings.svelte";

  let { teamId }: { teamId: string } = $props();

  // svelte-ignore state_referenced_locally
  const openedTeamId = teamId;
  const labels = messages.teamSettings;
  const teamsClient = new TeamsClient(messages.accountPages);
  const authClient = new AuthClient(messages.accountPages);
  const session = useSettingsSession();

  function openTeamList(words: string) {
    toast.success(words);
    void goto(resolve("/settings/teams"), { replaceState: true });
  }

  const teamState = new TeamSettingsState(
    session.user?.id ?? "",
    {
      readTeam: () => teamsClient.readTeam(openedTeamId),
      listMembers: () => teamsClient.listMembers(openedTeamId),
      listInvitations: () => teamsClient.listInvitations(openedTeamId),
      renameTeam: (name) => teamsClient.renameTeam(openedTeamId, name),
      changeRole: (userId, role) => teamsClient.changeRole(openedTeamId, userId, role),
      removeMember: (userId) => teamsClient.removeMember(openedTeamId, userId),
      leaveTeam: () => teamsClient.leaveTeam(openedTeamId),
      invite: (email, role) => teamsClient.invite(openedTeamId, email, role),
      readIsEmailOn: () => authClient.readIsEmailOn(),
      sendInvitationAgain: (invitationId) =>
        teamsClient.sendInvitationAgain(openedTeamId, invitationId),
      revokeInvitation: (invitationId) => teamsClient.revokeInvitation(openedTeamId, invitationId),
      countDiagrams: () => teamsClient.countTeamDiagrams(openedTeamId),
      deleteTeam: (confirmation) => teamsClient.deleteTeam(openedTeamId, confirmation),
      onLeft: (team) => openTeamList(labels.left(team.name)),
      onDeleted: (team) => openTeamList(labels.deleted(team.name)),
      onSignedOut: () => void goToSignIn(),
    },
    { ...labels, unexpectedAnswer: messages.accountPages.unexpectedAnswer },
  );
  const singleSignOnClient = new SingleSignOnClient(messages.accountPages);
  const providerMembersState = new ProviderMembersState(
    {
      readProviderName: async () => (await authClient.publicInstance()).providerName,
      listClaimValues: () => singleSignOnClient.listClaimValues(openedTeamId),
      addClaimValue: (claimValue) => singleSignOnClient.addClaimValue(openedTeamId, claimValue),
      removeClaimValue: (value) => singleSignOnClient.removeClaimValue(openedTeamId, value),
      // What else the page may show has changed too.
      onForbidden: () => void teamState.load(),
      onSignedOut: () => void goToSignIn(),
    },
    {
      ...singleSignOnMessages.team,
      roleNames: labels.roleNames,
      unexpectedAnswer: messages.accountPages.unexpectedAnswer,
    },
  );
  void teamState.load();

  // Only whoever runs the team may ask for them.
  const canManage = $derived(teamState.view.kind === "ready" && teamState.canManage);
  $effect(() => {
    if (canManage) {
      void providerMembersState.load();
    }
  });

  // The server answers the values only while the claim that brings members is named.
  $effect(() => {
    teamState.isProviderInCharge = providerMembersState.view.kind !== "hidden";
  });

  const pageName = $derived(
    teamState.view.kind === "ready" ? teamState.view.team.name : labels.teams,
  );
</script>

<svelte:head>
  <title>{pageName} | {messages.settingsPages.title} | {messages.appName}</title>
</svelte:head>

<TeamSettings
  {teamState}
  teamListHref={resolve("/settings/teams")}
  groupsHref={resolve("/settings/teams/[teamId]/groups", { teamId: openedTeamId })}
  auditHref={resolve("/settings/teams/[teamId]/audit", { teamId: openedTeamId })}
  tokensHref={resolve("/settings/teams/[teamId]/tokens", { teamId: openedTeamId })}
>
  {#snippet providerMembers()}
    <ProviderMembers {providerMembersState} />
  {/snippet}
</TeamSettings>
