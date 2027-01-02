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

/** Opens what a lock refused, for a copy of it (DM-12.6). */
export const loadLockedOutChanges =
  __APP_MODE__ === "server" ? () => import("./locked-out-changes.ts") : undefined;

/** Puts typed code of an earlier page back (RT-06.2). */
export const loadKeptCodeRestorer =
  __APP_MODE__ === "server"
    ? async () => (await import("./kept-code-restorer.svelte")).default
    : undefined;

/** The part of it that has no place any more; the static build has it for the design preview. */
export const loadUnplacedCodeDialog = __HAS_DESIGN_PREVIEW__
  ? async () => (await import("./unplaced-code-dialog.svelte")).default
  : undefined;
