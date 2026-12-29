// The code of the pages about API tokens (AP-01.8). The builds' constants are read here themselves, so an
// import is removed with its branch: the static build has no API.
/** Loads the page of /settings/tokens; undefined in the static build. */
export const loadOwnApiTokensStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./own-api-tokens-start-page.svelte")).default
    : undefined;

/** Loads the page of a team's tokens, /settings/teams/<team id>/tokens; undefined in the static build. */
export const loadTeamApiTokensStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./team-api-tokens-start-page.svelte")).default
    : undefined;

/** Loads the design preview's pages; undefined in a build without the preview. */
export const loadPreviewApiTokens = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-api-tokens.svelte")
  : undefined;
