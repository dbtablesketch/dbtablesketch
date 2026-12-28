// The code of /login and /settings/account, and of their previews. The builds' constants are read here
// themselves, so an import is removed with its branch: the static build has nobody who signs in.
/** Loads the page of /login; undefined in the static build. */
export const loadLoginStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./login-start-page.svelte")).default
    : undefined;

/** Loads the page of /settings/account; undefined in the static build. */
export const loadAccountStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./account-start-page.svelte")).default
    : undefined;

/** Loads the design preview's sign-in page and account page; undefined in a build without the preview. */
export const loadPreviewSignIn = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-sign-in.svelte")
  : undefined;
