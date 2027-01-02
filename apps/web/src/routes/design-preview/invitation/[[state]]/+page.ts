// The design preview of the invitation page: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewInvitation } from "#lib/features/teams/load-invitation-page.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "signed-out",
  "signed-in",
  "other-account",
  "not-found",
  "sign-up-closed",
  "diagram-signed-out",
  "diagram-signed-in",
  "instance-signed-out",
  "instance-signed-in",
  "instance-other-account",
  "provider",
  "provider-passwords-off",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "signed-out";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewInvitation === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
