<script lang="ts">
  // The team pages in the design preview: the app's own pages and states on a sample team, looked at
  // by a member, an admin or an owner.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { TeamListState } from "#lib/features/teams/team-list-state.svelte.ts";
  import TeamList from "#lib/features/teams/team-list.svelte";
  import { TeamSettingsState } from "#lib/features/teams/team-settings-state.svelte.ts";
  import TeamSettings from "#lib/features/teams/team-settings.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import type { TeamRole } from "#lib/server-api/teams-client.ts";

  import { previewTeamRequests, previewTeams, previewUserIds } from "./preview-team.ts";

  let { viewName }: { viewName: "list" | "no-teams" | TeamRole } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const { unexpectedAnswer } = messages.accountPages;

  const previewAddress = (state: string) => resolve("/design-preview/teams/[[state]]", { state });
  // eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in previewAddress
  const open = (state: string) => void goto(previewAddress(state));

  function openTeamList(): TeamListState {
    const listState = new TeamListState(
      {
        listTeams: async () => (openedView === "no-teams" ? [] : previewTeams),
        createTeam: async (name) => ({ id: "owner", name, role: "owner" }),
        onCreated: () => open("owner"),
        onSignedOut: () => {},
      },
      unexpectedAnswer,
    );
    void listState.load();
    return listState;
  }

  function openTeam(viewerRole: TeamRole): TeamSettingsState {
    const teamState = new TeamSettingsState(
      previewUserIds[viewerRole],
      {
        ...previewTeamRequests(viewerRole),
        onLeft: () => open("list"),
        onDeleted: () => open("list"),
        onSignedOut: () => {},
      },
      { ...messages.teamSettings, unexpectedAnswer },
    );
    void teamState.load();
    return teamState;
  }

  const shown =
    openedView === "list" || openedView === "no-teams"
      ? { listState: openTeamList() }
      : { teamState: openTeam(openedView) };

  const sections = [
    { href: previewAddress("list"), label: messages.teamSettings.teams, isCurrent: true },
  ];
</script>

<SettingsFrame {sections}>
  {#if shown.listState}
    <TeamList listState={shown.listState} teamAddress={previewAddress} />
  {:else if shown.teamState}
    <TeamSettings teamState={shown.teamState} teamListHref={previewAddress("list")} />
  {/if}
</SettingsFrame>
