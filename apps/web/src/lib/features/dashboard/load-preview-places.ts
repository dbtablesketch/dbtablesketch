// The design preview of the dashboard's places. The build's constant is read here itself, so a build
// without the preview has none of its code (as in teams/load-team-pages.ts).
/** Loads the preview; undefined in a build without it. */
export const loadPreviewPlaces = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-places.svelte")
  : undefined;
