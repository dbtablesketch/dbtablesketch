// The invitation page's code. The builds' constants are read here themselves, so an import is removed
// with its branch: the static build has nothing that asks for an invitation.
/** Loads the page of /invite; undefined in the static build. */
export const loadInvitationStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./invitation-start-page.svelte")).default
    : undefined;

/** Loads the design preview's invitation page; undefined in a build without the preview. */
export const loadPreviewInvitation = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-invitation.svelte")
  : undefined;
