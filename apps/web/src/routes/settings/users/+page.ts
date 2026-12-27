// Only in the server build; the layout answers the static build with the not-found page.
import { loadUsersStartPage } from "#lib/features/users/load-users-page.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => ({
  UsersStartPage: await loadUsersStartPage?.(),
});
