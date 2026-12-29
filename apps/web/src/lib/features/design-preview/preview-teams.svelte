<script lang="ts">
  // The team pages in the design preview: the app's own pages and states on a sample team, looked at
  // by a member, an admin or an owner.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { TeamApiTokensState } from "#lib/features/api-tokens/team-api-tokens-state.svelte.ts";
  import TeamApiTokens from "#lib/features/api-tokens/team-api-tokens.svelte";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { ProviderMembersState } from "#lib/features/teams/provider-members-state.svelte.ts";
  import ProviderMembers from "#lib/features/teams/provider-members.svelte";
  import { TeamGroupsState } from "#lib/features/teams/team-groups-state.svelte.ts";
  import TeamGroups from "#lib/features/teams/team-groups.svelte";
  import { TeamListState } from "#lib/features/teams/team-list-state.svelte.ts";
  import TeamList from "#lib/features/teams/team-list.svelte";
  import { TeamSettingsState } from "#lib/features/teams/team-settings-state.svelte.ts";
  import TeamSettings from "#lib/features/teams/team-settings.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { singleSignOnMessages } from "#lib/i18n/single-sign-on-messages.ts";
  import type { TeamApiToken } from "#lib/server-api/api-tokens-client.ts";
  import type { TeamRole } from "#lib/server-api/teams-client.ts";

  import {
    previewGroupRequests,
    previewProviderRequests,
    previewTeamRequests,
    previewTeams,
    previewTokenRequests,
    previewUserIds,
  } from "./preview-team.ts";

  type ViewName =
    | "list"
    | "no-teams"
    | "groups"
    | "groups-member"
    | "owner-email"
    | "provider"
    | "provider-empty"
    | "tokens"
    | "tokens-empty"
    | "tokens-member"
    | "tokens-revoke"
    | TeamRole;

  let { viewName }: { viewName: ViewName } = $props();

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

  function openTeam(
    viewerRole: TeamRole,
    isEmailOn = false,
    hasProviderMembers = false,
  ): TeamSettingsState {
    const teamState = new TeamSettingsState(
      previewUserIds[viewerRole],
      {
        ...previewTeamRequests(viewerRole, isEmailOn, hasProviderMembers),
        onLeft: () => open("list"),
        onDeleted: () => open("list"),
        onSignedOut: () => {},
      },
      { ...messages.teamSettings, unexpectedAnswer },
    );
    void teamState.load();
    return teamState;
  }

  function openProviderMembers(): ProviderMembersState {
    const providerMembersState = new ProviderMembersState(
      {
        ...previewProviderRequests(openedView),
        onForbidden: () => {},
        onSignedOut: () => {},
      },
      {
        ...singleSignOnMessages.team,
        roleNames: messages.teamSettings.roleNames,
        unexpectedAnswer,
      },
    );
    void providerMembersState.load();
    return providerMembersState;
  }

  function openGroups(viewerRole: TeamRole): TeamGroupsState {
    const groupsState = new TeamGroupsState(
      { ...previewGroupRequests(viewerRole), onSignedOut: () => {} },
      { ...peopleMessages.teamGroups, unexpectedAnswer },
    );
    void groupsState.load();
    return groupsState;
  }

  function openTokens(): TeamApiTokensState {
    const tokensState = new TeamApiTokensState(
      previewUserIds.owner,
      { ...previewTokenRequests(openedView), onSignedOut: () => {} },
      unexpectedAnswer,
    );
    void tokensState.load().then(() => {
      if (openedView === "tokens-revoke" && tokensState.view.kind === "ready") {
        tokensState.revocation.ask(tokensState.view.tokens[0] as TeamApiToken);
      }
    });
    return tokensState;
  }

  function openView() {
    switch (openedView) {
      case "list":
      case "no-teams":
        return { listState: openTeamList() };
      case "groups":
        return { groupsState: openGroups("owner"), teamHref: previewAddress("owner") };
      case "groups-member":
        return { groupsState: openGroups("member"), teamHref: previewAddress("member") };
      case "tokens":
      case "tokens-empty":
      case "tokens-revoke":
        return { tokensState: openTokens(), teamHref: previewAddress("owner") };
      case "tokens-member":
        return { tokensState: openTokens(), teamHref: previewAddress("member") };
      case "owner-email":
        return { teamState: openTeam("owner", true), groupsHref: previewAddress("groups") };
      case "provider":
      case "provider-empty":
        return { teamState: openTeam("owner", false, true), groupsHref: previewAddress("groups") };
      default:
        return {
          teamState: openTeam(openedView),
          groupsHref: previewAddress(openedView === "member" ? "groups-member" : "groups"),
        };
    }
  }

  const shown = openView();
  const providerMembersState = openProviderMembers();

  $effect(() => {
    if (shown.teamState !== undefined) {
      shown.teamState.isProviderInCharge = providerMembersState.view.kind !== "hidden";
    }
  });

  const sections = [
    { href: previewAddress("list"), label: messages.teamSettings.teams, isCurrent: true },
  ];
</script>

<SettingsFrame {sections}>
  {#if shown.listState}
    <TeamList listState={shown.listState} teamAddress={previewAddress} />
  {:else if shown.teamState}
    <TeamSettings
      teamState={shown.teamState}
      teamListHref={previewAddress("list")}
      groupsHref={shown.groupsHref}
      auditHref={resolve("/design-preview/audit/[[state]]", { state: "team" })}
      tokensHref={previewAddress("tokens")}
    >
      {#snippet providerMembers()}
        <ProviderMembers {providerMembersState} />
      {/snippet}
    </TeamSettings>
  {:else if shown.groupsState}
    <TeamGroups groupsState={shown.groupsState} teamHref={shown.teamHref} />
  {:else if shown.tokensState}
    <TeamApiTokens tokensState={shown.tokensState} teamHref={shown.teamHref} />
  {/if}
</SettingsFrame>
