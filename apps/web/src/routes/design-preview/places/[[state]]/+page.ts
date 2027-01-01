// The design preview of the dashboard's places: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewPlaces } from "#lib/features/dashboard/load-preview-places.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "personal",
  "team",
  "no-teams",
  "shared",
  "first-time",
  "folders",
  "no-folders",
  "many-folders",
  "member-folders",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "personal";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewPlaces === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
