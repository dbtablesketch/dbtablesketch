// The design preview of the page about API tokens: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewApiTokens } from "#lib/features/api-tokens/load-api-token-pages.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "list",
  "empty",
  "closed",
  "failed",
  "new",
  "new-refused",
  "new-sign-in-again",
  "made",
  "revoke",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "list";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewApiTokens === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
