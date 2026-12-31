// Picks the release the site shows and checks it before `next build` (WS-07.1, WS-07.2, D1 of
// docs/plans/tasks/download-page/README.md). Writes lib/download/shown-release.generated.json,
// the one file every page reads: `null` while no release has a manifest, else the checked
// release. A release whose manifest disagrees with its assets or SHA256SUMS fails the build with
// every problem listed. The same release's descriptions of the API and of the agent's tools go to
// lib/reference/reference-files.generated.json (WS-08.1, D4 of
// docs/plans/archive/mcp-setup-and-reference/README.md), checked too; a release without them is fine.
//
//     bun scripts/fetch-shown-release.ts
//
// Reads GitHub's Releases API (with GITHUB_TOKEN as a bearer token when set), or the fixture file
// SITE_RELEASES_FIXTURE names: `{ "releases": [...], "assetTexts": { "<download url>": "..." } }`.
// A failed request in CI (CI set) or a broken fixture fails the build; on a laptop without the
// network it writes `null` with a warning.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import {
  mcpToolsFileName,
  openApiFileName,
  type ReferenceFileName,
  referenceFileProblem,
} from "../../scripts/release/reference-files";
import {
  manifestFileName,
  parseSha256Sums,
  sumsFileName,
} from "../../scripts/release/release-assets";
import {
  betaShownFirst,
  type GitHubRelease,
  olderReleasesFrom,
  pickNewerBeta,
  pickShownRelease,
  type ShownRelease,
  shownReleaseFrom,
} from "../lib/download/shown-release";
import {
  noReferenceTexts,
  type ReferenceTexts,
  referenceTextsFilePath,
} from "../lib/reference/load-reference-files";
import { siteChannel, type SiteChannel } from "../lib/site-channel";

export const shownReleaseFilePath = join(
  import.meta.dir,
  "..",
  "lib",
  "download",
  "shown-release.generated.json",
);

const repository = "shibbirweb/dbtablesketch";

/** A fixture release list: the API's answer and each asset's text, keyed by its download URL. */
export type ReleasesFixture = {
  releases: GitHubRelease[];
  assetTexts: Record<string, string>;
};

/** Where the releases and their assets' text come from: the API or a fixture. */
export type ReleaseSource = {
  listReleases: () => Promise<GitHubRelease[]>;
  readAssetText: (downloadUrl: string) => Promise<string>;
};

/** The releases of a fixture file (SITE_RELEASES_FIXTURE). */
export function fixtureReleaseSource(fixturePath: string): ReleaseSource {
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as ReleasesFixture;
  return {
    listReleases: async () => fixture.releases,
    readAssetText: async (downloadUrl) => {
      const text = fixture.assetTexts[downloadUrl];
      if (text === undefined) {
        throw new Error(`The fixture ${fixturePath} has no text for ${downloadUrl}`);
      }
      return text;
    },
  };
}

/** The repository's releases from GitHub's Releases API. */
export function gitHubReleaseSource({
  token,
  apiUrl,
}: {
  token: string;
  apiUrl: string;
}): ReleaseSource {
  return {
    listReleases: async () => {
      const response = await fetch(`${apiUrl}/repos/${repository}/releases?per_page=100`, {
        headers: {
          accept: "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
          ...(token === "" ? {} : { authorization: `Bearer ${token}` }),
        },
      });
      if (!response.ok) {
        throw new Error(`GitHub answered ${response.status} for the releases list`);
      }
      return (await response.json()) as GitHubRelease[];
    },
    // Release assets of a public repository download without a token, and the download
    // redirects to another host, which must never receive the token.
    readAssetText: async (downloadUrl) => {
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        throw new Error(`Downloading ${downloadUrl} answered ${response.status}`);
      }
      return await response.text();
    },
  };
}

/** The text of a release's asset, or null when the release has no asset of this name. */
async function readTextOfAsset(
  source: ReleaseSource,
  release: GitHubRelease,
  fileName: string,
): Promise<string | null> {
  const asset = release.assets.find((candidate) => candidate.name === fileName);
  return asset === undefined ? null : await source.readAssetText(asset.browser_download_url);
}

/**
 * WS-08.1: the descriptions of the API and the tools that a checked release carries, null for one it
 * does not have, or why the build fails: another hash than SHA256SUMS lists, or something else than
 * the file's name says.
 */
async function readReferenceTexts(
  source: ReleaseSource,
  release: GitHubRelease,
  version: string,
): Promise<{ referenceTexts: ReferenceTexts } | { problems: string[] }> {
  const sumsText = (await readTextOfAsset(source, release, sumsFileName)) ?? "";
  const listedHashes = parseSha256Sums(sumsText).hashes;
  const problems: string[] = [];
  const checkedText = async (fileName: ReferenceFileName): Promise<string | null> => {
    const text = await readTextOfAsset(source, release, fileName);
    if (text === null) {
      return null;
    }
    const sha256 = new Bun.CryptoHasher("sha256").update(text).digest("hex");
    const problem =
      sha256 === listedHashes.get(fileName)
        ? referenceFileProblem(fileName, text)
        : `${fileName} has another SHA-256 than ${sumsFileName} lists`;
    if (problem !== null) {
      problems.push(`${release.tag_name}: ${problem}`);
    }
    return text;
  };
  const referenceTexts: ReferenceTexts = {
    version,
    openApiText: await checkedText(openApiFileName),
    mcpToolsText: await checkedText(mcpToolsFileName),
  };
  return problems.length > 0 ? { problems } : { referenceTexts };
}

/** One release with its manifest and checksums checked, or its problems under its tag. */
async function readCheckedRelease(
  source: ReleaseSource,
  release: GitHubRelease,
): Promise<{ shownRelease: ShownRelease } | { problems: string[] }> {
  const result = shownReleaseFrom({
    release,
    manifestText: (await readTextOfAsset(source, release, manifestFileName)) ?? "",
    sha256SumsText: (await readTextOfAsset(source, release, sumsFileName)) ?? "",
  });
  if ("problems" in result) {
    return {
      problems: result.problems.map((problem) => `${release.tag_name}: ${problem}`),
    };
  }
  return result;
}

/**
 * The checked shown release, with the newer beta beside a stable one and the older releases, null
 * when no release has a manifest, or the problems that fail the build. With it come the shown
 * release's own descriptions of the API and the tools, never those of the newer beta. The beta's own
 * site shows the beta first and has no descriptions, since `/api/` and `/mcp/` are at the root alone
 * (WS-04.1).
 */
export async function readShownRelease(
  source: ReleaseSource,
  channel: SiteChannel | null = null,
): Promise<
  { shownRelease: ShownRelease | null; referenceTexts: ReferenceTexts } | { problems: string[] }
> {
  const releases = await source.listReleases();
  const release = pickShownRelease(releases);
  if (release === null) {
    return { shownRelease: null, referenceTexts: noReferenceTexts };
  }
  const shownResult = await readCheckedRelease(source, release);
  if ("problems" in shownResult) {
    return shownResult;
  }
  const { shownRelease } = shownResult;
  const referenceResult = await readReferenceTexts(source, release, shownRelease.version);
  if ("problems" in referenceResult) {
    return referenceResult;
  }
  const newerBeta = pickNewerBeta(releases, release);
  if (newerBeta !== null) {
    const betaResult = await readCheckedRelease(source, newerBeta);
    if ("problems" in betaResult) {
      return betaResult;
    }
    shownRelease.newerBeta = betaResult.shownRelease;
  }
  const olderReleases = olderReleasesFrom(
    releases,
    newerBeta === null ? [release] : [release, newerBeta],
    shownRelease.dockerImage.slice(0, shownRelease.dockerImage.lastIndexOf(":")),
  );
  if (olderReleases.length > 0) {
    shownRelease.olderReleases = olderReleases;
  }
  if (channel === "beta") {
    return { shownRelease: betaShownFirst(shownRelease), referenceTexts: noReferenceTexts };
  }
  return { shownRelease, referenceTexts: referenceResult.referenceTexts };
}

/** Writes a generated file that pages read. */
function writeGeneratedFile(filePath: string, content: ShownRelease | ReferenceTexts | null): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(content, null, 2)}\n`);
}

/** Runs the step; returns the exit code. */
export async function runFetchShownRelease({
  filePath,
  referenceFilePath,
  fixturePath,
  token,
  apiUrl,
  isCi,
  channel = null,
}: {
  filePath: string;
  referenceFilePath: string;
  fixturePath: string;
  token: string;
  apiUrl: string;
  isCi: boolean;
  /** The version of the site that is built, null while there is one alone. */
  channel?: SiteChannel | null;
}): Promise<number> {
  // Written first, so the type check and every import find the files even when the step fails, and
  // no page is made from those of an earlier build.
  writeGeneratedFile(filePath, null);
  writeGeneratedFile(referenceFilePath, noReferenceTexts);
  let result: Awaited<ReturnType<typeof readShownRelease>>;
  try {
    const source =
      fixturePath === ""
        ? gitHubReleaseSource({ token, apiUrl })
        : fixtureReleaseSource(fixturePath);
    result = await readShownRelease(source, channel);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (isCi || fixturePath !== "") {
      console.error(`Could not read the releases: ${message}`);
      return 1;
    }
    console.warn(`Could not read the releases (${message}); the site shows no release.`);
    return 0;
  }
  if ("problems" in result) {
    console.error("The shown release fails its checks:");
    for (const problem of result.problems) {
      console.error(`- ${problem}`);
    }
    return 1;
  }
  writeGeneratedFile(filePath, result.shownRelease);
  writeGeneratedFile(referenceFilePath, result.referenceTexts);
  console.log(
    result.shownRelease === null
      ? "No release with a manifest; the site shows no release."
      : `The site shows ${result.shownRelease.version}.`,
  );
  return 0;
}

if (import.meta.main) {
  process.exitCode = await runFetchShownRelease({
    filePath: shownReleaseFilePath,
    referenceFilePath: join(import.meta.dir, "..", referenceTextsFilePath),
    fixturePath: process.env.SITE_RELEASES_FIXTURE ?? "",
    token: process.env.GITHUB_TOKEN ?? "",
    apiUrl: process.env.GITHUB_API_URL ?? "https://api.github.com",
    isCi: (process.env.CI ?? "") !== "" && process.env.CI !== "false",
    channel: siteChannel(),
  });
}
