// Only in the server build; the static build answers with the not-found page. The page is ready before
// it shows, since it reads the link once the navigation that opened it has ended.
import { loadInvitationStartPage } from "#lib/features/teams/load-invitation-page.ts";
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => {
  loadServerOnlyPage();
  return { InvitationStartPage: await loadInvitationStartPage?.() };
};
