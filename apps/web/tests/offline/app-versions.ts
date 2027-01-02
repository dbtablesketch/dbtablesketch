// The versions of the app that the tests of the installed app switch between.
import { fileURLToPath } from "node:url";

/** The path the app is served under, as on GitHub Pages. */
export const appBasePath = "/dbtablesketch/app";

/** In `dist/`, which git and every check ignore. A build empties `build/`, so they are not there. */
const versionsFolder = fileURLToPath(new URL("../../dist/offline-app/", import.meta.url));

type AppVersion = {
  commit: string;
  buildFolder: string;
  hasOfflineApp: boolean;
  /** Made-up IDs of the usage analytics (WS-11), which no other build of a test has. */
  googleIds?: { containerId: string; measurementId: string };
};

/**
 * Builds of this checkout that differ in the commit they say they are made from. The third has
 * PUBLIC_OFFLINE_APP=false: it removes the worker of the others (PG-18.8).
 */
export const appVersions = {
  first: { commit: "1".repeat(40), buildFolder: `${versionsFolder}first`, hasOfflineApp: true },
  second: {
    commit: "2".repeat(40),
    buildFolder: `${versionsFolder}second`,
    hasOfflineApp: true,
  },
  withoutWorker: {
    commit: "3".repeat(40),
    buildFolder: `${versionsFolder}without-worker`,
    hasOfflineApp: false,
  },
  /** As the published app is built, which asks whether visits may be counted (usage-analytics.spec.ts). */
  withUsageAnalytics: {
    commit: "4".repeat(40),
    buildFolder: `${versionsFolder}with-usage-analytics`,
    hasOfflineApp: true,
    googleIds: { containerId: "GTM-FIXTURE", measurementId: "G-FIXTURE" },
  },
} as const satisfies Record<string, AppVersion>;
