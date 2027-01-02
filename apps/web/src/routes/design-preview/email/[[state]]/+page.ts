// The design preview of the Email section: not found in a build without the preview (vite.config.ts)
// and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewEmail } from "#lib/features/settings/load-preview-email.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "off",
  "no-public-url",
  "on",
  "environment",
  "password-again",
  "test-sent",
  "test-failed-connect",
  "test-failed-tls",
  "test-failed-sign-in",
  "test-failed-send",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "off";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewEmail === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
