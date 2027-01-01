// Builds the app for the tests of the installed app: two versions, one that takes the worker back and
// one with the usage analytics, each into a folder of its own (app-versions.ts). Run it before `bun run test:offline`; it needs the WebAssembly modules.
//
//     bun run build:offline-versions
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { serviceWorkerFile } from "../../src/lib/features/offline-app/files-of-build.ts";
import { googleIdsEnvironment } from "../../../../scripts/google-ids.ts";
import { appBasePath, appVersions } from "./app-versions.ts";

const appFolder = fileURLToPath(new URL("../../", import.meta.url));

/** The names of a version's scripts: its pages' chunks, and its workers among the assets. */
function scriptNamesOf(buildFolder: string): string[] {
  return readdirSync(join(buildFolder, "_app", "immutable"), { recursive: true })
    .map(String)
    .filter((fileName) => fileName.endsWith(".js"));
}

for (const [versionName, appVersion] of Object.entries(appVersions)) {
  const { commit, buildFolder, hasOfflineApp } = appVersion;
  const googleIds = "googleIds" in appVersion ? appVersion.googleIds : null;
  execFileSync(
    "bunx",
    ["--bun", "vite", "build", "--config", "tests/offline/vite-version.config.ts"],
    {
      cwd: appFolder,
      stdio: "inherit",
      env: {
        ...process.env,
        PUBLIC_BASE_PATH: appBasePath,
        PUBLIC_APP_MODE: "static",
        PUBLIC_APP_CHANNEL: "dev",
        PUBLIC_APP_COMMIT: commit,
        PUBLIC_APP_RELEASE_TAG: "",
        PUBLIC_OFFLINE_APP: String(hasOfflineApp),
        OFFLINE_TEST_VERSION: versionName,
        ...googleIdsEnvironment("PUBLIC_", googleIds),
      },
    },
  );
  rmSync(buildFolder, { recursive: true, force: true });
  mkdirSync(dirname(buildFolder), { recursive: true });
  renameSync(join(appFolder, "build"), buildFolder);
}

// With the same name in both, no test could tell whose code a tab runs.
const secondScripts = new Set(scriptNamesOf(appVersions.second.buildFolder));
const pdfWorkers = scriptNamesOf(appVersions.first.buildFolder).filter((fileName) =>
  fileName.includes("diagram-pdf-worker"),
);
if (pdfWorkers.length === 0 || pdfWorkers.some((fileName) => secondScripts.has(fileName))) {
  throw new Error(
    `The worker that writes a PDF must be in both versions under two names: ${pdfWorkers.join(", ")}`,
  );
}

// What the usage analytics add to the published app, in the log, and a limit for its first load (WS-11).
execFileSync(
  "bun",
  [
    fileURLToPath(new URL("../../../../scripts/usage-analytics-size.ts", import.meta.url)),
    appVersions.first.buildFolder,
    appVersions.withUsageAnalytics.buildFolder,
  ],
  { stdio: "inherit" },
);

// What the worker loads for a first visit, in the log.
const keptFiles = readdirSync(appVersions.first.buildFolder, {
  recursive: true,
  withFileTypes: true,
})
  .filter((entry) => entry.isFile() && entry.name !== serviceWorkerFile)
  .map((entry) => readFileSync(join(entry.parentPath, entry.name)));
const rawBytes = keptFiles.reduce((bytes, file) => bytes + file.length, 0);
const gzipBytes = keptFiles.reduce((bytes, file) => bytes + gzipSync(file).length, 0);
console.log(
  `The worker keeps ${keptFiles.length} files: ${rawBytes} bytes, ${gzipBytes} bytes gzip`,
);
