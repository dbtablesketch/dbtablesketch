// Every published release and its Linux binary (DR-08.1): the list comes from GitHub, so a new
// release is upgraded in CI without a line added here. Nothing is left out silently: an empty
// list, a tag that is no version, a release without its files and a wrong checksum all throw and
// name the release.
//
// The CI job that uses this installs no packages, so it imports nothing that needs one.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { compareVersions, formatVersion, parseVersion, type Version } from "../version";
import { fetchGitHubJson } from "./github-api";

/** The target whose archive the upgrade runs: CI's runners are Linux on x86_64. */
export const upgradeTarget = "x86_64-unknown-linux-musl";
const sumsFileName = "SHA256SUMS";
const binaryName = "dbtablesketch";

const releasesPerPage = 100;
const downloadTimeoutMilliseconds = 120_000;

/** The part of GitHub's release the list reads. */
export type GitHubRelease = {
  tag_name: string;
  draft: boolean;
  assets: { name: string; browser_download_url: string }[];
};

export type PublishedRelease = {
  version: Version;
  /** The version as text, `0.1.0-beta.1`. */
  name: string;
  archiveName: string;
  archiveUrl: string;
  sumsUrl: string;
};

/** The published releases among GitHub's answer, betas too, oldest first. */
export function publishedReleases(answer: GitHubRelease[]): PublishedRelease[] {
  const problems: string[] = [];
  const releases: PublishedRelease[] = [];
  for (const release of answer.filter((candidate) => !candidate.draft)) {
    const version = parseVersion(release.tag_name);
    if (version === null) {
      problems.push(`the release ${release.tag_name} is not named after a version`);
      continue;
    }
    const name = formatVersion(version);
    const archiveName = `dbtablesketch-${name}-${upgradeTarget}.tar.gz`;
    const urlOf = (fileName: string) =>
      release.assets.find((asset) => asset.name === fileName)?.browser_download_url;
    const archiveUrl = urlOf(archiveName);
    const sumsUrl = urlOf(sumsFileName);
    if (archiveUrl === undefined || sumsUrl === undefined) {
      const missingNames = [
        ...(archiveUrl === undefined ? [archiveName] : []),
        ...(sumsUrl === undefined ? [sumsFileName] : []),
      ];
      problems.push(
        `the release ${name} has no ${missingNames.join(" and no ")}. While a release is being published its files are not there yet: that is no fault of the upgrade, so run this job again once they are`,
      );
      continue;
    }
    releases.push({ version, name, archiveName, archiveUrl, sumsUrl });
  }
  if (problems.length > 0) {
    throw new Error(`Not every release can be upgraded: ${problems.join("; ")}.`);
  }
  if (releases.length === 0) {
    throw new Error("GitHub lists no published release, so there is nothing to upgrade.");
  }
  return releases.sort((left, right) => compareVersions(left.version, right.version));
}

/** Reads every page of the releases. */
export async function fetchPublishedReleases(
  fetchPage: (repositoryPath: string) => Promise<GitHubRelease[]> = fetchGitHubJson,
): Promise<PublishedRelease[]> {
  const answer: GitHubRelease[] = [];
  for (let page = 1; ; page += 1) {
    const releasesOfPage = await fetchPage(`/releases?per_page=${releasesPerPage}&page=${page}`);
    answer.push(...releasesOfPage);
    if (releasesOfPage.length < releasesPerPage) {
      return publishedReleases(answer);
    }
  }
}

/** Why a file is not the one SHA256SUMS names, or null when it is. */
export function checksumProblem(
  fileName: string,
  content: Uint8Array,
  sha256Sums: string,
): string | null {
  const expectedHashes = sha256Sums
    .split("\n")
    .filter((line) => line.slice(64) === `  ${fileName}`)
    .map((line) => line.slice(0, 64));
  if (expectedHashes.length !== 1) {
    return `${sumsFileName} names ${fileName} ${expectedHashes.length} times, not once`;
  }
  const actualHash = new Bun.CryptoHasher("sha256").update(content).digest("hex");
  return actualHash === expectedHashes[0]
    ? null
    : `${fileName} does not have the checksum ${sumsFileName} gives it`;
}

async function download(url: string): Promise<Uint8Array> {
  const response = await fetch(url, { signal: AbortSignal.timeout(downloadTimeoutMilliseconds) });
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Downloads a release's archive into a new folder and unpacks it there once its checksum is
 * right; gives the path of the binary.
 */
export async function downloadReleaseBinary(
  release: PublishedRelease,
  folder: string,
): Promise<string> {
  const sha256Sums = new TextDecoder().decode(await download(release.sumsUrl));
  const archive = await download(release.archiveUrl);
  const problem = checksumProblem(release.archiveName, archive, sha256Sums);
  if (problem !== null) {
    throw new Error(`The release ${release.name} is refused: ${problem}.`);
  }
  mkdirSync(folder);
  const archivePath = join(folder, release.archiveName);
  writeFileSync(archivePath, archive);
  const unpacked = Bun.spawnSync(["tar", "-xzf", archivePath, "-C", folder, binaryName], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (unpacked.exitCode !== 0) {
    throw new Error(
      `The archive of ${release.name} cannot be unpacked: ${unpacked.stderr.toString().trim()}`,
    );
  }
  return join(folder, binaryName);
}
