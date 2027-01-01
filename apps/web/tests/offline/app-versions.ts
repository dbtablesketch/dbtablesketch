// The two versions of the app that the tests of the installed app switch between.
import { fileURLToPath } from "node:url";

/** The path the app is served under, as on GitHub Pages. */
export const appBasePath = "/dbtablesketch/app";

/** In `dist/`, which git and every check ignore. A build empties `build/`, so they are not there. */
const versionsFolder = fileURLToPath(new URL("../../dist/offline-app/", import.meta.url));

/** Two builds of this checkout that differ in the commit they say they are made from. */
export const appVersions = {
  first: { commit: "1".repeat(40), buildFolder: `${versionsFolder}first` },
  second: { commit: "2".repeat(40), buildFolder: `${versionsFolder}second` },
} as const;
