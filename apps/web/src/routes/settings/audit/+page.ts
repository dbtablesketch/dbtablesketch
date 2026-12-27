// Only in the server build; the layout answers the static build with the not-found page.
import { loadAuditLogStartPage } from "#lib/features/audit/load-audit-pages.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => ({
  AuditLogStartPage: await loadAuditLogStartPage?.(),
});
