// What the website's usage analytics is built with (WS-11). Read when the site is built, on the
// server side only, and handed to the components that run in the browser.
import {
  type GoogleIds,
  googleIdsOf,
  type SiteVersion,
  siteVersionOf,
  usageChoiceName,
} from "@dbtablesketch/usage-analytics";

import { siteChannel } from "../site-channel";
import { source } from "../source";

export type UsageSettings = {
  googleIds: GoogleIds;
  /** Where the answer is kept. */
  storageName: string;
  siteVersion: SiteVersion;
  /** The paths below `/docs/` that this build has: no other docs page is counted (D9). */
  docsPaths: string[];
};

/** Null in a build without both IDs, which asks and counts nothing (WS-11.1). */
export function siteUsageSettings(): UsageSettings | null {
  const googleIds = googleIdsOf(
    process.env.NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID,
    process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID,
  );
  if (googleIds === null) {
    return null;
  }
  return {
    googleIds,
    // The beta keeps an answer of its own, under the name its app uses too (WS-04.2).
    storageName: siteChannel() === "beta" ? `next-${usageChoiceName}` : usageChoiceName,
    // A site with one version alone is built from develop, as its app's channel says too.
    siteVersion: siteVersionOf(siteChannel()),
    docsPaths: source
      .getPages()
      .map((docsPage) => docsPage.slugs.join("/"))
      .filter((docsPath) => docsPath !== ""),
  };
}
