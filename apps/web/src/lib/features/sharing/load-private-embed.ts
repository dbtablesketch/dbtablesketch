// The code of a private diagram's embed and its window (SH-05). The builds' constants are read here
// themselves, so an import is removed with its branch: the static build shares nothing (SH-01.9).
/** Loads the page of /embed/d/<diagram id>; undefined in the static build. */
export const loadPrivateEmbedPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./private-embed-page.svelte")).default
    : undefined;

/** Loads the page of /connect-embed; undefined in the static build. */
export const loadConnectEmbedPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./connect-embed-page.svelte")).default
    : undefined;

/** Loads the design preview's private embed; undefined in a build without the preview. */
export const loadPreviewPrivateEmbed = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-private-embed.svelte")
  : undefined;
