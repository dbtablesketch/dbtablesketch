// The design preview of the audit logs: not found in a build without the preview (vite.config.ts) and
// for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewAudit } from "#lib/features/audit/load-audit-pages.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = ["instance", "team", "empty", "failed"] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "instance";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewAudit === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
