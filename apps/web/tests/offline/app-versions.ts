// The versions of the app that the tests of the installed app switch between.
import { fileURLToPath } from "node:url";

/** The path the app is served under, as on GitHub Pages. */
export const appBasePath = "/dbtablesketch/app";

/** In `dist/`, which git and every check ignore. A build empties `build/`, so they are not there. */
const versionsFolder = fileURLToPath(new URL("../../dist/offline-app/", import.meta.url));

/**
 * Builds of this checkout that differ in the commit they say they are made from. The last one has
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
} as const;
