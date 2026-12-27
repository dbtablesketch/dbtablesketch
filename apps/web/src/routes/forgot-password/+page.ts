// Only in the server build; the static build answers with the not-found page.
import { loadForgotPasswordStartPage } from "#lib/features/accounts/load-password-reset-pages.ts";
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => {
  loadServerOnlyPage();
  return { ForgotPasswordStartPage: await loadForgotPasswordStartPage?.() };
};
