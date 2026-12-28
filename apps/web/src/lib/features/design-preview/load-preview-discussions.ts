// The design preview's Discussions tab, only where the build has the panel (D2 of the
// discussions-panel plan). The build's constants are read here, as in load-discussions-panel.ts.
export const discussionsTab =
  __APP_MODE__ === "server" || import.meta.env.DEV
    ? { label: "Discussions", load: () => import("./preview-discussions-tab.svelte") }
    : undefined;
