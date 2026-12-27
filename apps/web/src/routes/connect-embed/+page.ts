// Only in the server build; the static build answers with the not-found page.
import { loadConnectEmbedPage } from "#lib/features/sharing/load-private-embed.ts";
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => {
  loadServerOnlyPage();
  return { ConnectEmbedPage: await loadConnectEmbedPage?.() };
};
