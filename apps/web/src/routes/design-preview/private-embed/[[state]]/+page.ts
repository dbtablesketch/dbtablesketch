// The design preview of a private diagram's embed and its window: not found in a build without the
// preview (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewPrivateEmbed } from "#lib/features/sharing/load-private-embed.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "signed-out",
  "connecting",
  "window-blocked",
  "no-access",
  "shown",
  "window-connecting",
  "window-connected",
  "window-no-access",
  "window-not-connected",
  "window-opened-alone",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "signed-out";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewPrivateEmbed === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
