// Live editing is loaded with the first diagram of a server. The static build has none of it, so
// the build's constant is read here (as in load-share-controls.ts).
export const loadLiveSaving =
  __APP_MODE__ === "server" ? () => import("./live-saving.svelte.ts") : undefined;

/** What lets a signed-in person's docs follow the changes (RT-04.2). */
export const loadDocsLiveFollower =
  __APP_MODE__ === "server" ? () => import("./docs-live-follower.ts") : undefined;

/** Said when the person's session ended (RT-04.4); the static build has it for the design preview. */
export const loadSignedOutBanner =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? async () => (await import("./signed-out-banner.svelte")).default
    : undefined;

/** Said when the server has another version of the app (RT-04.8), loaded as the one before. */
export const loadAppUpdatedBanner =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? async () => (await import("./app-updated-banner.svelte")).default
    : undefined;

/** What was refused after coming back (RT-04.5), loaded as the ones before. */
export const loadRefusedChangesDialog =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? async () => (await import("./refused-changes-dialog.svelte")).default
    : undefined;
