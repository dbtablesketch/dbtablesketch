// The design preview of the password reset: not found in a build without the preview (vite.config.ts)
// and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewPasswordReset } from "#lib/features/accounts/load-password-reset-pages.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "ask",
  "ask-sent",
  "ask-refused",
  "ask-too-often",
  "email-off",
  "new-password",
  "new-password-refused",
  "link-missing",
  "link-not-working",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "ask";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewPasswordReset === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
