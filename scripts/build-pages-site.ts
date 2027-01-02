// Builds one GitHub Pages site (07-site.md, 12-phase-0.md W9): the website at the base path and
// the app in static mode at `<base>/app/`, in one folder to upload as the Pages artifact. Once a
// stable tag exists the site has two versions (WS-04, site-versions.ts): that release at the root,
// and this checkout at `<base>/next/` with an app of its own.
//
//     PAGES_BASE_PATH=/dbtablesketch bun scripts/build-pages-site.ts
//
// Output: website/out (the Next.js static export).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

import { appBuildEnvironment, buildTaggedApp } from "./build-tagged-app";
import { googleIdsEnvironment, googleIdsFromEnvironment } from "./google-ids";
import {
  docsPagesOf,
  normalizeBasePath,
  readVersionTags,
  type SiteVersion,
  siteVersionsFrom,
  withTagCheckout,
} from "./site-versions";

export type BuildStep = {
  /** The workspace folder the build runs in, relative to its checkout's root. */
  folder: string;
  environment: Record<string, string>;
};

/**
 * The two builds of a version and their settings: the website at the base path, the app under
 * /app. `websiteSettings` are the website's own beside its base path (`websiteSettingsOf`). Both get
 * the IDs of the usage analytics, which only a deploy has (WS-11.1).
 */
export function pagesBuildSteps(
  basePath: string,
  appChannel: string,
  websiteSettings: Record<string, string> = {},
  googleIds = googleIdsFromEnvironment(),
): BuildStep[] {
  return [
    {
      folder: "website",
      environment: {
        NEXT_PUBLIC_BASE_PATH: basePath,
        ...googleIdsEnvironment("NEXT_PUBLIC_", googleIds),
        ...websiteSettings,
      },
    },
    {
      folder: "apps/web",
      environment: appBuildEnvironment(basePath, appChannel, undefined, googleIds),
    },
  ];
}

/**
 * What the website of one version is told beside its base path: which version it is, the docs pages
 * the other one has, and for a tag the checkout its content comes from with the tag's name, for the
 * links to files on GitHub. Nothing while the site has one version alone (WS-04.1).
 */
function websiteSettingsOf(
  repositoryRoot: string,
  checkoutFolder: string,
  version: SiteVersion,
  versions: SiteVersion[],
): Record<string, string> {
  const otherVersion = versions.find((candidate) => candidate !== version);
  if (otherVersion === undefined) {
    return {};
  }
  const otherReference =
    otherVersion.gitReference === null ? "HEAD" : `refs/tags/${otherVersion.gitReference}`;
  return {
    SITE_CHANNEL: version.channel,
    SITE_OTHER_DOCS_PAGES: docsPagesOf(repositoryRoot, otherReference).join(" "),
    ...(version.gitReference === null
      ? {}
      : { SITE_CONTENT_ROOT: checkoutFolder, SITE_CONTENT_TAG: version.gitReference }),
  };
}

/** Runs one build; `repositoryRoot` is the checkout its folder is in. */
export type RunBuildStep = (repositoryRoot: string, step: BuildStep) => void;

export function runBuildStep(repositoryRoot: string, step: BuildStep): void {
  execFileSync("bun", ["run", "build"], {
    cwd: join(repositoryRoot, step.folder),
    stdio: "inherit",
    env: { ...process.env, ...step.environment },
  });
}

/** What builds a version; a test brings its own. */
export type SiteBuilders = {
  /** Runs a build of this checkout. */
  runStep: RunBuildStep;
  /** Builds the app in a tag's checkout and returns the folder that holds it. */
  buildTaggedApp: (checkoutFolder: string, environment: Record<string, string>) => string;
};

const siteBuilders: SiteBuilders = {
  runStep: runBuildStep,
  buildTaggedApp: (checkoutFolder, environment) => buildTaggedApp(checkoutFolder, environment),
};

/** Moves a built folder to a place in the site that no page of the website may have taken. */
function moveIntoSite(builtFolder: string, siteFolder: string, folderName: string): void {
  const targetFolder = join(siteFolder, folderName);
  if (existsSync(targetFolder)) {
    throw new Error(
      `The website build has its own ${folderName}/ folder, which the build itself fills.`,
    );
  }
  renameSync(builtFolder, targetFolder);
}

/** Builds one version into website/out: today's website with the content and app of a checkout. */
function buildSiteVersion(
  repositoryRoot: string,
  checkoutFolder: string,
  basePath: string,
  channel: string,
  websiteSettings: Record<string, string>,
  builders: SiteBuilders,
): void {
  const isTagged = checkoutFolder !== repositoryRoot;
  let builtAppFolder = join(repositoryRoot, "apps", "web", "build");
  for (const step of pagesBuildSteps(basePath, channel, websiteSettings)) {
    // The website's code is always this checkout's; only the app is built in the version's own.
    if (isTagged && step.folder === "apps/web") {
      builtAppFolder = builders.buildTaggedApp(checkoutFolder, step.environment);
    } else {
      builders.runStep(repositoryRoot, step);
    }
  }
  const siteFolder = join(repositoryRoot, "website", "out");
  const appFolder = join(siteFolder, "app");
  if (existsSync(appFolder)) {
    throw new Error("The website build has its own app/ folder; the app must own <base>/app/.");
  }
  cpSync(builtAppFolder, appFolder, { recursive: true });
}

/**
 * Builds every version of the site into <repositoryRoot>/website/out and returns that folder.
 * Every version's website is written to that same folder, so all but the last, the root, wait
 * beside it until the root is there to hold them.
 */
export function buildPagesSite(
  repositoryRoot: string,
  basePath: string,
  versions: SiteVersion[],
  builders: SiteBuilders = siteBuilders,
): string {
  const siteFolder = join(repositoryRoot, "website", "out");
  const waitingFolder = join(repositoryRoot, "website", "out-versions");
  const rootVersion = versions.find((version) => version.path === "");
  if (rootVersion === undefined) {
    throw new Error("The site needs a version at its root.");
  }
  const versionsUnderRoot = versions.filter((version) => version !== rootVersion);
  rmSync(waitingFolder, { recursive: true, force: true });
  try {
    for (const version of [...versionsUnderRoot, rootVersion]) {
      const buildFrom = (checkoutFolder: string): void => {
        const versionBasePath = `${basePath}${version.path}`;
        buildSiteVersion(
          repositoryRoot,
          checkoutFolder,
          versionBasePath,
          version.channel,
          websiteSettingsOf(repositoryRoot, checkoutFolder, version, versions),
          builders,
        );
      };
      if (version.gitReference === null) {
        buildFrom(repositoryRoot);
      } else {
        withTagCheckout(repositoryRoot, version.gitReference, buildFrom);
      }
      if (version !== rootVersion) {
        mkdirSync(waitingFolder, { recursive: true });
        renameSync(siteFolder, join(waitingFolder, version.path.slice(1)));
      }
    }
    for (const version of versionsUnderRoot) {
      const folderName = version.path.slice(1);
      moveIntoSite(join(waitingFolder, folderName), siteFolder, folderName);
    }
  } finally {
    rmSync(waitingFolder, { recursive: true, force: true });
  }
  return siteFolder;
}

if (import.meta.main) {
  const repositoryRoot = join(import.meta.dir, "..");
  const basePath = normalizeBasePath(process.env.PAGES_BASE_PATH ?? "");
  const checkoutChannel = process.env.PUBLIC_APP_CHANNEL ?? "dev";
  const versions = siteVersionsFrom(readVersionTags(repositoryRoot), checkoutChannel);
  const siteFolder = buildPagesSite(repositoryRoot, basePath, versions);
  console.log(`\nPages site ready in ${siteFolder} (base path "${basePath || "/"}").`);
}
