// Only in the server build; the layout answers the static build with the not-found page.
import { loadOwnApiTokensStartPage } from "#lib/features/api-tokens/load-api-token-pages.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => ({
  OwnApiTokensStartPage: await loadOwnApiTokensStartPage?.(),
});
