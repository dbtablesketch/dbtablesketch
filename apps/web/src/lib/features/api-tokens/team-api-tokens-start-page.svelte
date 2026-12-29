<script lang="ts">
  // A team's API tokens on a server, /settings/teams/<team id>/tokens (AP-01.8). The route makes it anew
  // for another team.
  import { resolve } from "$app/paths";

  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { apiTokenMessages } from "#lib/i18n/api-token-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { ApiTokensClient } from "#lib/server-api/api-tokens-client.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import { TeamApiTokensState } from "./team-api-tokens-state.svelte.ts";
  import TeamApiTokens from "./team-api-tokens.svelte";

  let { teamId }: { teamId: string } = $props();

  // svelte-ignore state_referenced_locally
  const openedTeamId = teamId;
  const session = useSettingsSession();
  const tokensClient = new ApiTokensClient(messages.accountPages);
  const teamsClient = new TeamsClient(messages.accountPages);

  const tokensState = new TeamApiTokensState(
    session.user?.id ?? "",
    {
      readTeamName: async () => (await teamsClient.readTeam(openedTeamId)).name,
      listTokens: () => tokensClient.listTeamTokens(openedTeamId),
      revokeToken: (tokenId) => tokensClient.revokeTeamToken(openedTeamId, tokenId),
      onSignedOut: () => void goToSignIn(),
    },
    messages.accountPages.unexpectedAnswer,
  );
  void tokensState.load();

  const pageName = $derived(
    tokensState.teamName === null
      ? apiTokenMessages.heading
      : `${apiTokenMessages.heading}, ${tokensState.teamName}`,
  );
</script>

<svelte:head>
  <title>{pageName} | {messages.settingsPages.title} | {messages.appName}</title>
</svelte:head>

<TeamApiTokens
  {tokensState}
  teamHref={resolve("/settings/teams/[teamId]", { teamId: openedTeamId })}
/>
