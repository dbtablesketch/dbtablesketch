// The Discussions tab of the right panel, loaded when it is first shown. Only a server has discussions
// (DS-07.6), so the static build has neither the tab nor a file of it; the dev server has it for the
// design preview (D2 of the discussions-panel plan). The build's constants are read here, so the
// bundler drops the import.
export const discussionsTab =
  __APP_MODE__ === "server" || import.meta.env.DEV
    ? { label: "Discussions", loadPanel: () => import("./discussions-panel.svelte") }
    : undefined;
