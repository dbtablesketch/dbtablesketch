// The code of a person's own AI key (AI-13). The build's constants are read here themselves, so an import
// is removed with its branch: the static build has none of it, not even in its design preview.
/** Loads the design preview's section; undefined in a build without the preview or without a server. */
export const loadPreviewOwnAiKey =
  __HAS_DESIGN_PREVIEW__ && (__APP_MODE__ === "server" || import.meta.env.MODE === "development")
    ? () => import("#lib/features/design-preview/preview-own-ai-key.svelte")
    : undefined;
