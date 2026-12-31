// Runs after `next build`: takes the sitemap out of the beta's site under /next/, with the
// robots.txt that names it, since its pages stay out of search results (WS-04.4). The static export
// cannot leave a file out by itself (see `remove-download-page.ts`).
//
//     bun scripts/remove-beta-sitemap.ts
import { rmSync } from "node:fs";
import { join } from "node:path";

import { type SiteChannel, siteChannel } from "../lib/site-channel";

/** Removes both files from the beta's built site; true when it is the beta's. */
export function removeSitemapOfBeta({
  siteFolder,
  channel,
}: {
  siteFolder: string;
  channel: SiteChannel | null;
}): boolean {
  if (channel !== "beta") {
    return false;
  }
  for (const fileName of ["sitemap.xml", "robots.txt"]) {
    // Without `force`: a file that Next.js writes elsewhere one day must not stay unnoticed.
    rmSync(join(siteFolder, fileName));
  }
  return true;
}

if (import.meta.main) {
  const isRemoved = removeSitemapOfBeta({
    siteFolder: join(import.meta.dir, "..", "out"),
    channel: siteChannel(),
  });
  console.log(isRemoved ? "This is the beta's site; removed its sitemap." : "Kept the sitemap.");
}
