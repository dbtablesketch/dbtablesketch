<script lang="ts">
  // A team's groups on a server, /settings/teams/<team id>/groups (TM-05.6). The route makes it anew
  // for another team.
  import { resolve } from "$app/paths";

  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import { TeamGroupsState } from "./team-groups-state.svelte.ts";
  import TeamGroups from "./team-groups.svelte";

  let { teamId }: { teamId: string } = $props();

  // svelte-ignore state_referenced_locally
  const openedTeamId = teamId;
  const labels = peopleMessages.teamGroups;
  const teamsClient = new TeamsClient(messages.accountPages);

  const groupsState = new TeamGroupsState(
    {
      readTeam: () => teamsClient.readTeam(openedTeamId),
      listMembers: () => teamsClient.listMembers(openedTeamId),
      listGroups: () => teamsClient.listGroups(openedTeamId),
      createGroup: (name, defaultLevel) =>
        teamsClient.createGroup(openedTeamId, name, defaultLevel),
      changeGroup: (groupId, change) => teamsClient.changeGroup(openedTeamId, groupId, change),
      deleteGroup: (groupId) => teamsClient.deleteGroup(openedTeamId, groupId),
      addMember: (groupId, userId) => teamsClient.addGroupMember(openedTeamId, groupId, userId),
      removeMember: (groupId, userId) =>
        teamsClient.removeGroupMember(openedTeamId, groupId, userId),
      onSignedOut: () => void goToSignIn(),
    },
    { ...labels, unexpectedAnswer: messages.accountPages.unexpectedAnswer },
  );
  void groupsState.load();

  const pageName = $derived(
    groupsState.view.kind === "ready"
      ? `${labels.heading}, ${groupsState.view.team.name}`
      : labels.heading,
  );
</script>

<svelte:head>
  <title>{pageName} | {messages.settingsPages.title} | {messages.appName}</title>
</svelte:head>

<TeamGroups
  {groupsState}
  teamHref={resolve("/settings/teams/[teamId]", { teamId: openedTeamId })}
/>
