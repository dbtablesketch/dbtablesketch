// Live editing is loaded with the first diagram of a server. The static build has none of it, so
// the build's constant is read here (as in load-share-controls.ts).
export const loadLiveSaving =
  __APP_MODE__ === "server" ? () => import("./live-saving.svelte.ts") : undefined;
