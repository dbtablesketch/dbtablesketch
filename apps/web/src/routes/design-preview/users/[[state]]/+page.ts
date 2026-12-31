// The design preview of the accounts: not found in a build without the preview (vite.config.ts) and for
// a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewUsers } from "#lib/features/users/load-users-page.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "few",
  "many",
  "failed",
  "more-failed",
  "suspend",
  "unsuspend",
  "make-admin",
  "remove-admin",
  "suspend-self",
  "remove-self",
  "remove-photo",
  "refused",
  "invite",
  "invitation-link",
  "email",
  "email-invite",
  "email-queued",
  "email-not-sent",
  "delete",
  "delete-owners",
  "delete-refused",
  "delete-gone",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "few";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewUsers === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
