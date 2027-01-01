// The app build. SvelteKit runs in single-page mode (11-ui-architecture.md, Technology): no
// server rendering and one fallback page for client-side routes. The base path comes from the
// build: `/dbtablesketch/app` on GitHub Pages (PUBLIC_BASE_PATH), empty in server mode. The mode
// comes from PUBLIC_APP_MODE: `static` when unset, `server` for the build the binary serves
// (`bun run build:server`, served from `/`).
/// <reference types="vitest/config" />
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import adapter from "@sveltejs/adapter-static";
import type { Adapter } from "@sveltejs/kit";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

import { googleIdsOf } from "../../packages/usage-analytics/src/google-ids.ts";
import { readUserDocs } from "../../scripts/user-docs-file.ts";
import { appModeFromBuildSetting } from "./src/lib/app-mode.ts";
import { hasDesignPreview } from "./src/lib/design-preview-setting.ts";
import {
  serviceWorkerFile,
  withFilesOfBuild,
} from "./src/lib/features/offline-app/files-of-build.ts";
import { hasOfflineAppFromBuildSetting } from "./src/lib/features/offline-app/offline-app-setting.ts";
import { googleIdsOfBuild } from "./src/lib/features/usage-analytics/usage-analytics-setting.ts";
import { withOriginTrialToken } from "./src/lib/origin-trial.ts";
import { withRobotsOfSite } from "./src/lib/page-robots.ts";
import { withSharingTags } from "./src/lib/page-sharing-tags.ts";
import { webAppIconsFolder } from "./src/lib/web-app-icons.ts";
import {
  webAppManifest,
  webAppManifestFile,
  withManifestLink,
} from "./src/lib/web-app-manifest.ts";

const appPackage = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};
const uiFolder = fileURLToPath(new URL("../../packages/ui/src", import.meta.url));
const uiLibrary = `${uiFolder}/lib`;
const basePath = process.env.PUBLIC_BASE_PATH ?? "";
const appMode = appModeFromBuildSetting(process.env.PUBLIC_APP_MODE);
/** False for a build that takes the static app's service worker back (PG-18.8). */
const hasOfflineApp =
  hasOfflineAppFromBuildSetting(process.env.PUBLIC_OFFLINE_APP) && appMode === "static";
const wasmModulesFolder = fileURLToPath(new URL("./src/lib/core/wasm-modules", import.meta.url));

/** The core's own module of this build (D26): the core with live editing for a server alone. */
const coreGlue = appMode === "server" ? "live-core/live-core.js" : "core/core.js";

/** Puts the core with live editing in the place of the static app's in the build for a server. */
const coreOfAppMode = {
  find: /^\.\/built-core$/,
  replacement: fileURLToPath(
    new URL(
      `./src/lib/core/${appMode === "server" ? "built-live-core" : "built-core"}.ts`,
      import.meta.url,
    ),
  ),
};

/**
 * Stops a build that lacks the core's WebAssembly modules (the core worker imports them):
 * they are built from Rust, not committed, so a build needs `bun run build:wasm` first.
 */
function requireWasmModules(): Plugin {
  return {
    name: "dbtablesketch-require-wasm-modules",
    apply: "build",
    buildStart() {
      for (const moduleFile of [coreGlue, "import/import.js", "dbml/dbml.js", "export/export.js"]) {
        if (!existsSync(`${wasmModulesFolder}/${moduleFile}`)) {
          throw new Error(
            `${wasmModulesFolder}/${moduleFile} is missing: build the core's WebAssembly modules first with bun run build:wasm (crates/dbtablesketch-wasm/README.md)`,
          );
        }
      }
    },
  };
}

/**
 * The user docs as one file (NV-12.1), written before anything reads the app's modules, so the dev
 * server and Vitest have it too. `user-docs-file.ts` imports its address. A build has the file even
 * while no page asks for it, and stops when `docs/wiki/` is missing. The dev server reads the docs
 * once, when it starts.
 */
function userDocsFile(): Plugin {
  const wikiFolder = fileURLToPath(new URL("../../docs/wiki", import.meta.url));
  const generatedFile = fileURLToPath(
    new URL("./src/lib/features/docs-search/user-docs.generated.json", import.meta.url),
  );
  return {
    name: "dbtablesketch-user-docs-file",
    config() {
      const fileText = JSON.stringify(readUserDocs(wikiFolder));
      // Written only when it changed, so a second Vite beside this one never finds it half written.
      if (!existsSync(generatedFile) || readFileSync(generatedFile, "utf8") !== fileText) {
        writeFileSync(generatedFile, fileText);
      }
    },
    buildStart() {
      if (this.environment.mode === "build" && this.environment.name === "client") {
        this.emitFile({
          type: "asset",
          name: basename(generatedFile),
          source: readFileSync(generatedFile),
        });
      }
    },
  };
}

/** Each glue's default module URL (wasm-bindgen `--target web`), by the glue it is in. */
const glueDefaultUrls = {
  "core/core.js": "module_or_path = new URL('core_bg.wasm', import.meta.url);",
  "live-core/live-core.js": "module_or_path = new URL('live-core_bg.wasm', import.meta.url);",
  "import/import.js": "module_or_path = new URL('import_bg.wasm', import.meta.url);",
  "dbml/dbml.js": "module_or_path = new URL('dbml_bg.wasm', import.meta.url);",
  "export/export.js": "module_or_path = new URL('export_bg.wasm', import.meta.url);",
};

/**
 * Removes the default module URL from every glue in the worker bundles. The page compiles the
 * modules and posts them to the workers (core-module-loading.ts, import-module-loading.ts), so a
 * default would only make Vite emit a second copy of a module next to the workers, and a worker
 * started from its kept Blob URL script (PG-10.2) could not resolve it. A glue without that line
 * stops the build, so a new wasm-bindgen cannot bring the copy back unnoticed.
 */
function glueTakesModuleFromPage(): Plugin {
  return {
    name: "dbtablesketch-glue-takes-module-from-page",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      const glue = Object.entries(glueDefaultUrls).find(([glueFile]) =>
        id.startsWith(`${wasmModulesFolder}/${glueFile}`),
      );
      if (glue === undefined) {
        return null;
      }
      const [, defaultUrl] = glue;
      if (!code.includes(defaultUrl)) {
        throw new Error(
          `${id} no longer has the line ${defaultUrl} that the build removes: update glueTakesModuleFromPage in vite.config.ts`,
        );
      }
      return {
        code: code.replace(
          defaultUrl,
          "throw new Error('The WebAssembly module comes from the page (core-module-loading.ts)');",
        ),
        map: null,
      };
    },
  };
}

/** The output of a git command, or "" when git is missing or this is not a repository. */
function gitOutput(gitArguments: string[]): string {
  try {
    return execFileSync("git", gitArguments, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/**
 * The commit and release tag the build is made from (SV-09.1, D2 of the source-code-link plan):
 * PUBLIC_APP_COMMIT and PUBLIC_APP_RELEASE_TAG when set (the image build has no `.git`), else
 * HEAD's commit and HEAD's `v<version>` tag from git, each "" when unknown.
 */
function buildSourceValues(): { commit: string; releaseTag: string } {
  const commit = process.env.PUBLIC_APP_COMMIT ?? gitOutput(["rev-parse", "HEAD"]);
  const versionTag = `v${appPackage.version}`;
  const releaseTag =
    process.env.PUBLIC_APP_RELEASE_TAG ??
    (gitOutput(["tag", "--points-at", "HEAD"]).split("\n").includes(versionTag) ? versionTag : "");
  return { commit, releaseTag };
}

/**
 * The build's name for SvelteKit and for the worker of the installed app (PG-18.3): the release tag
 * and the commit, or the version where neither is known. SvelteKit's own default is the time, with
 * which a second build of the same commit would be a new version with nothing new in it.
 */
function buildVersionName({ commit, releaseTag }: { commit: string; releaseTag: string }): string {
  return [releaseTag, commit].filter((part) => part !== "").join("-") || appPackage.version;
}

/** Puts the manifest and its icons in the written build (PG-18.1), and gives the page with its link. */
function withWebAppManifest(page: string, buildFolder: string): string {
  const iconsFolder = fileURLToPath(new URL(`./${webAppIconsFolder}`, import.meta.url));
  cpSync(iconsFolder, `${buildFolder}/${webAppIconsFolder}`, { recursive: true });
  writeFileSync(
    `${buildFolder}/${webAppManifestFile}`,
    `${JSON.stringify(webAppManifest(basePath), null, 2)}\n`,
  );
  return withManifestLink(page, basePath);
}

/**
 * The worker's file: a path without one gives a build without a worker, as a server's has to be
 * (D33). A static build always has one, since a browser that got a worker asks for it again.
 */
function serviceWorkerSource(): string {
  if (appMode === "server") {
    return "src/no-service-worker";
  }
  return hasOfflineApp ? "src/service-worker" : "src/service-worker/remove-offline-app";
}

/** Names every file of the finished build in its service worker, which keeps them (PG-18.3). */
function listFilesInServiceWorker(buildFolder: string): void {
  const filePaths = readdirSync(buildFolder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(buildFolder, join(entry.parentPath, entry.name)))
    .map((filePath) => filePath.split(sep).join("/"));
  const workerPath = `${buildFolder}/${serviceWorkerFile}`;
  writeFileSync(workerPath, withFilesOfBuild(readFileSync(workerPath, "utf8"), filePaths));
}

/**
 * The static files with one page for every address, which gets the origin trial's token if set,
 * `noindex` in the beta's site, and in static mode alone the manifest that lets it be installed, the
 * tags of shared links in the website's app and the service worker's list of files.
 */
function staticFilesAdapter(): Adapter {
  const staticFiles = adapter({ fallback: "index.html" });
  return {
    ...staticFiles,
    async adapt(builder) {
      await staticFiles.adapt(builder);
      const token = process.env.PUBLIC_ORIGIN_TRIAL_TOKEN ?? "";
      const buildFolder = fileURLToPath(new URL("./build", import.meta.url));
      const pageFile = `${buildFolder}/index.html`;
      const writtenPage = readFileSync(pageFile, "utf8");
      const sitePage = withRobotsOfSite(writtenPage, basePath);
      const page = withOriginTrialToken(
        appMode === "static"
          ? withSharingTags(withWebAppManifest(sitePage, buildFolder), basePath)
          : sitePage,
        token,
      );
      if (page !== writtenPage) {
        writeFileSync(pageFile, page);
      }
      if (hasOfflineApp) {
        listFilesInServiceWorker(buildFolder);
      }
    },
  };
}

/**
 * The constants of the usage analytics (WS-11.1). Only a deploy sets the IDs (scripts/google-ids.ts),
 * and every other build has none of the code.
 */
function usageAnalyticsConstants(command: "build" | "serve"): Record<string, string> {
  const publishedIds = googleIdsOf(
    process.env.PUBLIC_GOOGLE_TAG_MANAGER_ID,
    process.env.PUBLIC_GOOGLE_ANALYTICS_ID,
  );
  const googleIds = googleIdsOfBuild({ command, appMode, googleIds: publishedIds });
  return {
    __HAS_USAGE_ANALYTICS__: JSON.stringify(googleIds !== null),
    __GOOGLE_IDS__: JSON.stringify(googleIds),
  };
}

const sourceValues = buildSourceValues();
const buildName = buildVersionName(sourceValues);
const timingTests = "src/**/*.timing.test.ts";

export default defineConfig(({ command }) => ({
  plugins: [
    requireWasmModules(),
    userDocsFile(),
    tailwindcss(),
    sveltekit({
      adapter: staticFilesAdapter(),
      // Absolute asset paths: deep links (and the ?route= restore) load the app from any path.
      paths: { base: basePath as "" | `/${string}`, relative: false },
      version: { name: buildName },
      // The app registers its worker itself, once it is idle (register-offline-app.ts).
      serviceWorker: { register: false },
      files: { serviceWorker: serviceWorkerSource() },
    }),
  ],
  worker: {
    plugins: () => [glueTakesModuleFromPage()],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // The dialog, menu, tooltip and button are on the start page, so they and what they
          // import stay one chunk. Without this, each part loaded with `import()` that uses only
          // some of them cuts that chunk into smaller ones, which compress worse, and the first
          // load grows (PF-03.1).
          groups: [
            {
              name: "start-page-controls",
              test: /packages\/ui\/src\/lib\/components\/ui\/(button|dialog|dropdown-menu|tooltip)\//,
            },
            {
              // The start page's own modules that the tools pages (IM-12) also use, for the same
              // reason.
              name: "start-page-modules",
              test: /apps\/web\/src\/lib\/(components\/app-logo|app-info|features\/source-code\/|features\/diagrams\/(create-new-diagram|opened-files|replace-file-dialog|save-places|saved-time|saving-preferences)|storage\/(file-storage|storage-context))/,
            },
          ],
        },
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(appPackage.version),
    __APP_CHANNEL__: JSON.stringify(process.env.PUBLIC_APP_CHANNEL ?? "dev"),
    __APP_BASE_PATH__: JSON.stringify(basePath),
    __APP_MODE__: JSON.stringify(appMode),
    __APP_COMMIT__: JSON.stringify(sourceValues.commit),
    __APP_BUILD_NAME__: JSON.stringify(buildName),
    __APP_RELEASE_TAG__: JSON.stringify(sourceValues.releaseTag),
    __HAS_DESIGN_PREVIEW__: JSON.stringify(hasDesignPreview(command, process.env)),
    __HAS_OFFLINE_APP__: JSON.stringify(hasOfflineApp),
    ...usageAnalyticsConstants(command),
  },
  resolve: {
    // The UI package is used as source: its `.js` imports point at `.ts` files, also when it
    // imports itself, so every `@dbtablesketch/ui/...` import goes straight to its source.
    alias: [
      coreOfAppMode,
      { find: "@dbtablesketch/ui/theme.css", replacement: `${uiFolder}/theme.css` },
      { find: /^@dbtablesketch\/ui\/(.+)\.js$/, replacement: `${uiLibrary}/$1.ts` },
    ],
  },
  server: { fs: { allow: [uiFolder] } },
  test: {
    // Tests that hold a time run after the others and one at a time, so nothing beside them on a
    // busy runner counts as theirs.
    projects: [
      {
        extends: true,
        test: { name: "app", include: ["{src,tests}/**/*.test.ts"], exclude: [timingTests] },
      },
      {
        extends: true,
        test: {
          name: "timing",
          include: [timingTests],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
}));
