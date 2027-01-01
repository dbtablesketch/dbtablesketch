// The design preview of a person's own AI key: not found in a build without the preview or for the
// static app (load-own-ai-key.ts), and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewOwnAiKey } from "#lib/features/assistant-settings/load-own-ai-key.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "none",
  "set",
  "with-server",
  "uses-server",
  "turned-off",
  "address-gone",
  "not-encrypted",
  "uses-missing-server",
  "key-again",
  "last-failure",
  "test-passed",
  "test-failed-connect",
  "test-failed-tls",
  "test-failed-sign-in",
  "test-failed-model",
  "test-failed-tools",
  "test-failed-context",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "none";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewOwnAiKey === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
