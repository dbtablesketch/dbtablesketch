// Shared by the tests of the site with a stable release and the beta (WS-04, versioned-*.spec.ts).
import type { BrowserContextOptions } from "@playwright/test";

import { firstVisitAnswered } from "../../../apps/web/tests/e2e/first-visit-answered";
import { basePath } from "../../playwright.config";
import { betaVersion, stableVersion } from "../../scripts/fixtures/versioned-site";

export const betaBasePath = `${basePath}/next`;

export const siteVersions = [
  { siteBasePath: basePath, version: stableVersion, channel: "stable" },
  { siteBasePath: betaBasePath, version: betaVersion, channel: "beta" },
] as const;

/**
 * A browser where the first-visit question (PG-11.4) is answered in both apps. The beta keeps its
 * answer under a name of its own (apps/web/src/lib/storage/storage-names.ts).
 */
export function answeredInBothApps(siteUrl: string): BrowserContextOptions["storageState"] {
  const { name, value } = firstVisitAnswered;
  return {
    cookies: [],
    origins: [
      {
        origin: new URL(siteUrl).origin,
        localStorage: [
          { name, value },
          { name: `next-${name}`, value },
        ],
      },
    ],
  };
}
