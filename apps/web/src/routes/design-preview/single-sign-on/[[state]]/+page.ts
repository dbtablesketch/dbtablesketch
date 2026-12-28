// The design preview of the Single sign-on section: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewSingleSignOn } from "#lib/features/settings/load-single-sign-on.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "off",
  "no-public-url",
  "on",
  "environment",
  "unreachable",
  "secret-again",
  "turning-passwords-off",
  "passwords-off",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "off";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewSingleSignOn === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
