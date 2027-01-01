// Builds the app of a release tag for the GitHub Pages site (WS-04.2, 07-site.md, Versioned
// builds) inside the tag's own checkout: with the packages, the Rust toolchain, the wasm-bindgen
// and the scripts that the tag pins. The build of a tag never changes, so it is kept in the folder
// that TAGGED_APP_CACHE names, by the tag's commit and the build's settings.
//
//     TAGGED_APP_CACHE=<folder> bun scripts/build-tagged-app.ts   # fills the folder
//     bun scripts/build-tagged-app.ts --cache-keys                # the keys of CI's cache
//
// Without a stable tag neither does anything. website.yml runs both before the site is built.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";

import { googleIdsEnvironment, googleIdsFromEnvironment } from "./google-ids";
import {
  gitOutput,
  normalizeBasePath,
  readVersionTags,
  siteVersionsFrom,
  withTagCheckout,
} from "./site-versions";

/**
 * The settings of a version's app, in static mode under the version's own base path. With
 * PUBLIC_OFFLINE_APP=false the app removes its service worker (PG-18.8): named here, so that a tag's
 * app that was kept with the worker is not taken for the one without. The IDs of the usage analytics
 * are here for the same reason: with other IDs, or none, it is another build (WS-11.1).
 */
export function appBuildEnvironment(
  versionBasePath: string,
  appChannel: string,
  offlineAppSetting = process.env.PUBLIC_OFFLINE_APP ?? "",
  googleIds = googleIdsFromEnvironment(),
): Record<string, string> {
  return {
    PUBLIC_BASE_PATH: `${versionBasePath}/app`,
    PUBLIC_APP_MODE: "static",
    PUBLIC_APP_CHANNEL: appChannel,
    ...(offlineAppSetting === "" ? {} : { PUBLIC_OFFLINE_APP: offlineAppSetting }),
    ...googleIdsEnvironment("PUBLIC_", googleIds),
  };
}

function shortHash(text: string): string {
  return new Bun.CryptoHasher("sha256").update(text).digest("hex").slice(0, 12);
}

/** The folder name a tag's built app is kept under: its commit and what it was built with. */
export function taggedAppName(commit: string, environment: Record<string, string>): string {
  return `${commit}-${shortHash(JSON.stringify(Object.entries(environment).sort()))}`;
}

/**
 * The keys of CI's cache. The origin trial's token is in the built page and only a deploy has it,
 * so a deploy takes nothing but a build with its own token, while a pull request, which has none,
 * may take the one that `develop` built.
 */
export function taggedAppCacheKeys(
  appName: string,
  originTrialToken: string,
): { key: string; fallbackKey: string } {
  const keyStart = `tagged-app-${appName}-`;
  return {
    key: `${keyStart}${shortHash(originTrialToken)}`,
    fallbackKey: originTrialToken === "" ? keyStart : "",
  };
}

/** Runs one command in a folder, with these variables beside the ones of this process. */
export type RunCommand = (
  command: string[],
  workingFolder: string,
  environment: Record<string, string>,
) => void;

const runCommandHere: RunCommand = ([program = "", ...programArguments], cwd, environment) => {
  execFileSync(program, programArguments, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...environment },
  });
};

/** Every step runs in the checkout, so rustup and Bun read what the tag pins. */
function runTagBuild(
  checkoutFolder: string,
  environment: Record<string, string>,
  runCommand: RunCommand,
): void {
  const appFolder = join(checkoutFolder, "apps", "web");
  // In target/, which git ignores and which goes with the checkout.
  const toolsFolder = join(checkoutFolder, "target", "build-tools");
  const binaryFolderFile = join(toolsFolder, "binary-folder.txt");
  mkdirSync(toolsFolder, { recursive: true });
  runCommand(["bun", "install", "--frozen-lockfile"], checkoutFolder, {});
  runCommand(["rustup", "toolchain", "install"], checkoutFolder, {});
  // The tag's script tells GITHUB_PATH where the binary is. A file of our own keeps the tag's
  // wasm-bindgen out of the PATH of the workflow's later steps.
  runCommand(["bun", "scripts/ci/install-wasm-bindgen.ts", toolsFolder], checkoutFolder, {
    GITHUB_PATH: binaryFolderFile,
  });
  const binaryFolder = readFileSync(binaryFolderFile, "utf8").trim();
  runCommand(["bun", "run", "build:wasm"], appFolder, {
    WASM_BINDGEN: join(binaryFolder, "wasm-bindgen"),
  });
  runCommand(["bun", "run", "build"], appFolder, environment);
}

/**
 * Builds the app in a tag's checkout and returns the folder that holds it. With a cache folder the
 * build is kept there, and one that is kept already is not made again.
 */
export function buildTaggedApp(
  checkoutFolder: string,
  environment: Record<string, string>,
  cacheFolder = process.env.TAGGED_APP_CACHE ?? "",
  runCommand: RunCommand = runCommandHere,
): string {
  const builtFolder = join(checkoutFolder, "apps", "web", "build");
  if (cacheFolder === "") {
    runTagBuild(checkoutFolder, environment, runCommand);
    return builtFolder;
  }
  const commit = gitOutput(checkoutFolder, ["rev-parse", "HEAD"]).trim();
  const keptFolder = join(cacheFolder, taggedAppName(commit, environment));
  if (!existsSync(keptFolder)) {
    runTagBuild(checkoutFolder, environment, runCommand);
    // Renamed once it is whole, so a copy that stopped halfway is never taken for the app.
    const unfinishedFolder = `${keptFolder}.unfinished`;
    rmSync(unfinishedFolder, { recursive: true, force: true });
    mkdirSync(cacheFolder, { recursive: true });
    cpSync(builtFolder, unfinishedFolder, { recursive: true });
    renameSync(unfinishedFolder, keptFolder);
  }
  return keptFolder;
}

if (import.meta.main) {
  const repositoryRoot = join(import.meta.dir, "..");
  const basePath = normalizeBasePath(process.env.PAGES_BASE_PATH ?? "");
  for (const version of siteVersionsFrom(readVersionTags(repositoryRoot), "dev")) {
    const tag = version.gitReference;
    if (tag === null) {
      continue;
    }
    const environment = appBuildEnvironment(`${basePath}${version.path}`, version.channel);
    if (process.argv.includes("--cache-keys")) {
      const commit = gitOutput(repositoryRoot, ["rev-parse", `refs/tags/${tag}^{commit}`]).trim();
      const { key, fallbackKey } = taggedAppCacheKeys(
        taggedAppName(commit, environment),
        process.env.PUBLIC_ORIGIN_TRIAL_TOKEN ?? "",
      );
      const outputLines = `key=${key}\nfallback_key=${fallbackKey}\n`;
      console.log(`The app of ${tag}:\n${outputLines}`);
      if (process.env.GITHUB_OUTPUT) {
        appendFileSync(process.env.GITHUB_OUTPUT, outputLines);
      }
    } else if (process.env.TAGGED_APP_CACHE) {
      const appFolder = withTagCheckout(repositoryRoot, tag, (checkoutFolder) =>
        buildTaggedApp(checkoutFolder, environment),
      );
      console.log(`The app of ${tag} is in ${appFolder}.`);
    } else {
      throw new Error("TAGGED_APP_CACHE must name the folder that keeps the built app.");
    }
  }
}
