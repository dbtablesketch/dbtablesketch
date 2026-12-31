// Builds the whole site as it is once there is a stable release (WS-04): the release at the root and
// a newer `develop` at /next/, each with its docs and its app, from a fixture repository. The
// Playwright project `versioned-site` tests it.
//
//     PAGES_BASE_PATH=/dbtablesketch bun scripts/build-versioned-fixture-site.ts
//
// Takes the core's WebAssembly modules this checkout has (`bun run build:wasm` in apps/web), since
// both versions have its crates; scripts/build-tagged-app.ts, which builds a real tag's own, has
// tests of its own.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { buildPagesSite, runBuildStep, type SiteBuilders } from "../../scripts/build-pages-site";
import { normalizeBasePath, readVersionTags, siteVersionsFrom } from "../../scripts/site-versions";
import { makeVersionedRepository, versionedReleases } from "./fixtures/versioned-repository";

const wasmModulesPath = join("apps", "web", "src", "lib", "core", "wasm-modules");

/** Gives a checkout its packages and the WebAssembly modules. */
function prepareCheckout(repositoryRoot: string, checkoutFolder: string): void {
  execFileSync("bun", ["install", "--frozen-lockfile"], { cwd: checkoutFolder, stdio: "inherit" });
  cpSync(join(repositoryRoot, wasmModulesPath), join(checkoutFolder, wasmModulesPath), {
    recursive: true,
  });
}

/** Builds the site and copies it to `siteFolder`. */
export function buildVersionedFixtureSite(
  repositoryRoot: string,
  basePath: string,
  siteFolder: string,
): void {
  if (!existsSync(join(repositoryRoot, wasmModulesPath))) {
    throw new Error("Build the core's WebAssembly modules first: bun run build:wasm in apps/web.");
  }
  const temporaryFolder = mkdtempSync(join(tmpdir(), "versioned-site-"));
  const repositoryFolder = join(temporaryFolder, "repository");
  const releasesPath = join(temporaryFolder, "releases.json");
  try {
    makeVersionedRepository(repositoryRoot, repositoryFolder);
    writeFileSync(releasesPath, JSON.stringify(versionedReleases()));
    prepareCheckout(repositoryRoot, repositoryFolder);
    const builders: SiteBuilders = {
      runStep: (checkoutFolder, step) =>
        runBuildStep(checkoutFolder, {
          ...step,
          environment: {
            ...step.environment,
            SITE_RELEASES_FIXTURE: releasesPath,
            SITE_STAR_COUNT: "1",
          },
        }),
      buildTaggedApp: (checkoutFolder, environment) => {
        prepareCheckout(repositoryRoot, checkoutFolder);
        runBuildStep(checkoutFolder, { folder: join("apps", "web"), environment });
        return join(checkoutFolder, "apps", "web", "build");
      },
    };
    const versions = siteVersionsFrom(readVersionTags(repositoryFolder), "dev");
    const builtFolder = buildPagesSite(repositoryFolder, basePath, versions, builders);
    rmSync(siteFolder, { recursive: true, force: true });
    cpSync(builtFolder, siteFolder, { recursive: true });
  } finally {
    rmSync(temporaryFolder, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const websiteFolder = join(import.meta.dir, "..");
  const siteFolder = join(websiteFolder, "out-versioned-site");
  const basePath = normalizeBasePath(process.env.PAGES_BASE_PATH ?? "");
  buildVersionedFixtureSite(join(websiteFolder, ".."), basePath, siteFolder);
  console.log(`\nThe site with a stable release and a newer beta is in ${siteFolder}.`);
}
