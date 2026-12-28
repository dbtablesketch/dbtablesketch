// Only in the server build; the layout answers the static build with the not-found page.
import { loadAccountStartPage } from "#lib/features/accounts/load-sign-in-pages.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => ({
  AccountStartPage: await loadAccountStartPage?.(),
});
