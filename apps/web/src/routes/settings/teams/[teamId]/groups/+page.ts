// Only in the server build; the layout answers the static build with the not-found page.
import { loadTeamGroupsStartPage } from "#lib/features/teams/load-team-pages.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async ({ params }) => ({
  teamId: params.teamId,
  TeamGroupsStartPage: await loadTeamGroupsStartPage?.(),
});
