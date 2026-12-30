// Drawings are shared on a server only (RT-09.1), so the static build has this for the design preview
// alone; the build's constants are read here (as in load-presence.ts).
export const loadSharingViews =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? () => import("./sharing-views.ts")
    : undefined;
