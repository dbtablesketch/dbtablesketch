// The code of /settings/users. The builds' constants are read here themselves, so an import is removed
// with its branch: the static build has nothing that asks for accounts.
/** Loads the page of the accounts; undefined in the static build. */
export const loadUsersStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./users-start-page.svelte")).default
    : undefined;

/** Loads the design preview's accounts; undefined in a build without the preview. */
export const loadPreviewUsers = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-users.svelte")
  : undefined;
