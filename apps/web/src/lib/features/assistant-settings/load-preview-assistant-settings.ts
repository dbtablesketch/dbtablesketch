// The Assistant section's design preview, the only place that shows the section until there is an
// assistant to ask. The build's constant is read here itself, so the import is removed with its branch
// in a build without the preview.
/** Loads the design preview's Assistant section; undefined in a build without the preview. */
export const loadPreviewAssistantSettings = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-assistant-settings.svelte")
  : undefined;
