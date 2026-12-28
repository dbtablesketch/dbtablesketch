// The Single sign-on section's code. The builds' constants are read here themselves, so an import is
// removed with its branch: the static build has no instance whose settings it could show.
/** Loads the section of /settings/instance; undefined in the static build. */
export const loadSingleSignOnSection =
  __APP_MODE__ === "server"
    ? async () => (await import("./single-sign-on-start-section.svelte")).default
    : undefined;

/** Loads the design preview's section; undefined in a build without the preview. */
export const loadPreviewSingleSignOn = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-single-sign-on.svelte")
  : undefined;
