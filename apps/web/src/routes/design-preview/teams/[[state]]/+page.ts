// The design preview of the team pages: not found in a build without the preview (vite.config.ts)
// and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewTeams } from "#lib/features/teams/load-team-pages.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "list",
  "no-teams",
  "member",
  "admin",
  "owner",
  "owner-email",
  "provider",
  "provider-empty",
  "groups",
  "groups-member",
  "tokens",
  "tokens-empty",
  "tokens-member",
  "tokens-revoke",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "list";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewTeams === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
