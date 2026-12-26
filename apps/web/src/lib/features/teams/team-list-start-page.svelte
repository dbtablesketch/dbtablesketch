<script lang="ts">
  // /settings/teams on a server.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import { TeamListState } from "./team-list-state.svelte.ts";
  import TeamList from "./team-list.svelte";

  const teamsClient = new TeamsClient(messages.accountPages);
  const teamAddress = (teamId: string) => resolve("/settings/teams/[teamId]", { teamId });

  const listState = new TeamListState(
    {
      listTeams: () => teamsClient.listTeams(),
      createTeam: (name) => teamsClient.createTeam(name),
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in teamAddress
      onCreated: (team) => void goto(teamAddress(team.id)),
      onSignedOut: () => void goToSignIn(),
    },
    messages.accountPages.unexpectedAnswer,
  );
  void listState.load();
</script>

<svelte:head>
  <title>{messages.teamSettings.teams} | {messages.settingsPages.title} | {messages.appName}</title>
</svelte:head>

<TeamList {listState} {teamAddress} />
