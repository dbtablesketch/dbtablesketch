// The design preview of the Assistant section: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewAssistantSettings } from "#lib/features/assistant-settings/load-assistant-settings.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "off",
  "on",
  "unencrypted",
  "environment",
  "key-again",
  "last-failure",
  "test-passed",
  "test-failed-connect",
  "test-failed-tls",
  "test-failed-sign-in",
  "test-failed-model",
  "test-failed-tools",
  "test-failed-context",
  "own-keys",
  "own-keys-off",
  "own-keys-no-addresses",
  "own-keys-environment",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "off";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewAssistantSettings === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
