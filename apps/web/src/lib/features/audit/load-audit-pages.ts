// The audit log pages' code. The builds' constants are read here themselves, so an import is removed
// with its branch: the static build has nothing that asks for a log.
/** Loads the page of an audit log, the instance's or a team's; undefined in the static build. */
export const loadAuditLogStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./audit-log-start-page.svelte")).default
    : undefined;

/** Loads the design preview's audit logs; undefined in a build without the preview. */
export const loadPreviewAudit = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-audit.svelte")
  : undefined;
