// The Assistant section's code. The builds' constants are read here themselves, so an import is removed
// with its branch: the static build has no instance whose settings it could show.
/** Loads the section of /settings/instance; undefined in the static build. */
export const loadAssistantSection =
  __APP_MODE__ === "server"
    ? async () => (await import("./assistant-start-section.svelte")).default
    : undefined;

/** Loads the design preview's section; undefined in a build without the preview. */
export const loadPreviewAssistantSettings = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-assistant-settings.svelte")
  : undefined;
