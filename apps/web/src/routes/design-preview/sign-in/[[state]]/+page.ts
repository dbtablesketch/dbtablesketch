// The design preview of signing in at a provider: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewSignIn } from "#lib/features/accounts/load-sign-in-pages.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "provider",
  "refused",
  "passwords-off",
  "provider-not-working",
  "signed-out",
  "account",
  "account-connected",
  "account-no-password",
  "account-signed-in-again",
  "account-refused",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "provider";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewSignIn === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
