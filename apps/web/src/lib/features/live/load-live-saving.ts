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
