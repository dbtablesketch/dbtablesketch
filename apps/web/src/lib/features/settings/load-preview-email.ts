// The Email section's design preview. The build's constant is read here itself, so the import is
// removed with its branch in a build without the preview.
/** Loads the design preview's Email section; undefined in a build without the preview. */
export const loadPreviewEmail = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-email.svelte")
  : undefined;
