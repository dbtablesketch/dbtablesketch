// Only in the server build; the static build answers with the not-found page. The page is ready before
// it shows, since it reads the link once the navigation that opened it has ended.
import { loadConfirmEmailStartPage } from "#lib/features/notifications/load-notification-pages.ts";
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => {
  loadServerOnlyPage();
  return { ConfirmEmailStartPage: await loadConfirmEmailStartPage?.() };
};
