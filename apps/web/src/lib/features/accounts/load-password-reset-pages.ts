// The code of the password reset's pages. The builds' constants are read here themselves, so an import
// is removed with its branch: the static build has nothing that asks for a reset.
/** Loads the page of /forgot-password; undefined in the static build. */
export const loadForgotPasswordStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./forgot-password-start-page.svelte")).default
    : undefined;

/** Loads the page of /reset-password; undefined in the static build. */
export const loadResetPasswordStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./reset-password-start-page.svelte")).default
    : undefined;

/** Loads the design preview's password reset; undefined in a build without the preview. */
export const loadPreviewPasswordReset = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-password-reset.svelte")
  : undefined;
