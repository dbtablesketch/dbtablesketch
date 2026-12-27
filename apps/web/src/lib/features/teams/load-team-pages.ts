// The team pages' code. The builds' constants are read here themselves, so an import is removed with
// its branch: the static build has nothing that asks for a team.
/** Loads the page of /settings/teams; undefined in the static build. */
export const loadTeamListStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./team-list-start-page.svelte")).default
    : undefined;

/** Loads one team's page, /settings/teams/<team id>; undefined in the static build. */
export const loadTeamSettingsStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./team-settings-start-page.svelte")).default
    : undefined;

/** Loads the page of a team's groups, /settings/teams/<team id>/groups; undefined in the static build. */
export const loadTeamGroupsStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./team-groups-start-page.svelte")).default
    : undefined;

/** Loads the design preview's team pages; undefined in a build without the preview. */
export const loadPreviewTeams = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-teams.svelte")
  : undefined;
