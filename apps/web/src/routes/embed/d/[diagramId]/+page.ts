// Only in the server build; the static build shares nothing (SH-01.9).
import { loadPrivateEmbedPage } from "#lib/features/sharing/load-private-embed.ts";
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => {
  loadServerOnlyPage();
  return { PrivateEmbedPage: await loadPrivateEmbedPage?.() };
};
