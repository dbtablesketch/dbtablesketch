// The design preview's sample discussions, only where the build has the panel (D2 of the
// discussions-panel plan). The build's constants are read here, as in load-discussions-panel.ts.
export const loadPreviewDiscussions =
  __APP_MODE__ === "server" || import.meta.env.DEV
    ? () => import("./preview-discussions.ts")
    : undefined;
