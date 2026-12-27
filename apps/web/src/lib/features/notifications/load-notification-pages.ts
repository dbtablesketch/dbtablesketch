// The code of the pages about a person's emails (AC-06). The builds' constants are read here themselves,
// so an import is removed with its branch: the static build sends no mail.
/** Loads the page of /confirm-email; undefined in the static build. */
export const loadConfirmEmailStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./confirm-email-start-page.svelte")).default
    : undefined;

/** Loads the page of /unsubscribe; undefined in the static build. */
export const loadUnsubscribeStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./unsubscribe-start-page.svelte")).default
    : undefined;

/** Loads the page of /settings/notifications; undefined in the static build. */
export const loadNotificationSettingsStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./notification-settings-start-page.svelte")).default
    : undefined;

/** Loads the design preview's pages; undefined in a build without the preview. */
export const loadPreviewNotifications = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-notifications.svelte")
  : undefined;
