// Builds the website alone (no app) once per fixture release, for the Playwright projects that
// need a release which does not exist yet (D2 of the download-page plan): `with-release` (a beta
// with a manifest and an image), `without-release` (no release), `with-reference` (the beta with the
// descriptions of the API and the tools, WS-08) and `with-one-reference` (the beta with the tools
// alone, one of them with HTML in its description) and `with-usage-analytics` (made-up IDs, WS-11,
// which no other build has). Each build is copied from `out` to its own folder. They run one after the other and before the main build, since every
// Next build writes into the same `.next` and `out`.
//
//     PAGES_BASE_PATH=/dbtablesketch bun scripts/build-fixture-sites.ts
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { googleIdsEnvironment } from "../../scripts/google-ids";
import { normalizeBasePath } from "../../scripts/site-versions";
import type { ReleasesFixture } from "./fetch-shown-release";
import { htmlInDescription } from "./fixtures/html-in-description";
import {
  releaseWithReferenceFiles,
  serverReferenceText,
} from "./fixtures/release-with-reference-files";
import { fixtureSupportAddress } from "./fixtures/support-address";

export type FixtureSiteBuild = {
  /** The Playwright project that tests this build. */
  projectName:
    | "with-release"
    | "without-release"
    | "with-reference"
    | "with-one-reference"
    | "with-usage-analytics";
  /** The releases the build reads. */
  readFixture: () => ReleasesFixture;
  /** The folder in `website/` the build is copied to. */
  siteFolderName: string;
  /** The GitHub stars the header has: many in one build, too few to show in the other. */
  starCount: number;
  /** The IDs of the usage analytics, which the builds without them know nothing of. */
  googleIds?: { containerId: string; measurementId: string };
  /** Where the project can be supported; the other builds have no address. */
  supportAddress?: string;
};

function readFixtureFile(fileName: string): ReleasesFixture {
  const fixturePath = join(import.meta.dir, "fixtures", "releases", fileName);
  return JSON.parse(readFileSync(fixturePath, "utf8")) as ReleasesFixture;
}

/** The server's tools, the first with HTML at the end of its description (WS-08.6). */
function toolsTextWithHtml(): string {
  const document = JSON.parse(serverReferenceText("mcp-tools.json")) as {
    tools: { description: string }[];
  };
  const [firstTool] = document.tools;
  if (firstTool === undefined) {
    throw new Error("The server's mcp/tools.json has no tool");
  }
  firstTool.description += ` ${htmlInDescription}`;
  return JSON.stringify(document, null, 2);
}

export const fixtureSiteBuilds: readonly FixtureSiteBuild[] = [
  {
    projectName: "with-release",
    readFixture: () => readFixtureFile("beta-with-manifest.json"),
    siteFolderName: "out-with-release",
    starCount: 1234,
    supportAddress: fixtureSupportAddress,
  },
  {
    projectName: "without-release",
    readFixture: () => readFixtureFile("no-releases.json"),
    siteFolderName: "out-without-release",
    starCount: 1,
  },
  {
    projectName: "with-reference",
    readFixture: () =>
      releaseWithReferenceFiles({
        "openapi-v1.json": serverReferenceText("openapi-v1.json"),
        "mcp-tools.json": serverReferenceText("mcp-tools.json"),
      }),
    siteFolderName: "out-with-reference",
    starCount: 1,
  },
  {
    projectName: "with-one-reference",
    readFixture: () => releaseWithReferenceFiles({ "mcp-tools.json": toolsTextWithHtml() }),
    siteFolderName: "out-with-one-reference",
    starCount: 1,
  },
  {
    projectName: "with-usage-analytics",
    readFixture: () => readFixtureFile("no-releases.json"),
    siteFolderName: "out-with-usage-analytics",
    starCount: 1,
    googleIds: { containerId: "GTM-FIXTURE", measurementId: "G-FIXTURE" },
  },
];

/**
 * Builds the site once. `next build` under Bun says only "Failed to type check." and not where, so
 * after a failed build the type check runs alone and its errors stand in the log.
 */
function buildSite(websiteFolder: string, environment: NodeJS.ProcessEnv): void {
  const options = { cwd: websiteFolder, stdio: "inherit", env: environment } as const;
  try {
    execFileSync("bun", ["run", "build"], options);
  } catch (buildFailure) {
    console.error("\nThe build failed. The type check says:");
    try {
      execFileSync("bun", ["--bun", "tsc", "--noEmit"], options);
      console.error("No type errors: the reason stands above.");
    } catch {
      // Its errors are in the log; the build's own failure is thrown below.
    }
    throw buildFailure;
  }
}

/** Builds every fixture site into `<websiteFolder>/<siteFolderName>`. */
export function buildFixtureSites(websiteFolder: string, basePath: string): void {
  const fixtureFolder = mkdtempSync(join(tmpdir(), "fixture-sites-"));
  for (const build of fixtureSiteBuilds) {
    const fixturePath = join(fixtureFolder, `${build.projectName}.json`);
    writeFileSync(fixturePath, JSON.stringify(build.readFixture()));
    buildSite(websiteFolder, {
      ...process.env,
      NEXT_PUBLIC_BASE_PATH: basePath,
      SITE_STAR_COUNT: String(build.starCount),
      SITE_RELEASES_FIXTURE: fixturePath,
      // Always set, since a deploy has the real address in its environment.
      NEXT_PUBLIC_SUPPORT_ADDRESS: build.supportAddress ?? "",
      ...googleIdsEnvironment("NEXT_PUBLIC_", build.googleIds ?? null),
    });
    const siteFolder = join(websiteFolder, build.siteFolderName);
    rmSync(siteFolder, { recursive: true, force: true });
    cpSync(join(websiteFolder, "out"), siteFolder, { recursive: true });
  }
  rmSync(fixtureFolder, { recursive: true, force: true });
}

if (import.meta.main) {
  const basePath = normalizeBasePath(process.env.PAGES_BASE_PATH ?? "");
  buildFixtureSites(join(import.meta.dir, ".."), basePath);
  console.log(
    `\nFixture sites ready: ${fixtureSiteBuilds.map((build) => build.siteFolderName).join(", ")}.`,
  );
}
