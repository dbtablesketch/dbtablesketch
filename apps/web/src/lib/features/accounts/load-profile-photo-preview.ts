/** Loads the design preview of the photo (AC-07); undefined in a build without the preview. */
export const loadPreviewProfilePhoto = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-profile-photo.svelte")
  : undefined;
