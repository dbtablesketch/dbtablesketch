// The design preview of the photo: not found in a build without the preview (vite.config.ts) and for a
// state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewProfilePhoto } from "#lib/features/accounts/load-profile-photo-preview.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = ["none", "photo", "refused", "not-loaded"] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "none";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewProfilePhoto === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
