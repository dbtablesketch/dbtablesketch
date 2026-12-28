// Who else has the diagram open is shown on a server only (RT-02), so the static build has it for
// the design preview alone; the build's constants are read here (as in load-live-saving.ts).
export const loadPresenceViews =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? () => import("./presence-views.ts")
    : undefined;

/** What follows the connection, which only a server has. */
export const loadDiagramPresence =
  __APP_MODE__ === "server" ? () => import("./diagram-presence.svelte.ts") : undefined;
