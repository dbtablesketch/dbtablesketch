// Copies the released server images from GitHub's registry to Docker Hub (SV-02.10,
// docs/plans/08-releases.md, Workflows).
//
//     bun scripts/release/docker-hub.ts     (GITHUB_TOKEN, GITHUB_REPOSITORY; docker logged in to Docker Hub)
//
// It compares instead of being told what is new: the tags of the newest beta and the newest stable
// release are read from both registries, and each one that is missing or different on Docker Hub is
// copied. So a run that failed is made up for by the next one, and a run with nothing to do changes
// nothing. The copy is the same image, both processors included, and is never built again.
import { compareVersions, formatVersion, parseVersion, type Version } from "../version";
import { dockerTags, imageNameOf } from "./docker-tags";
import { fetchGitHubJson } from "./github-api";
import type { GitHubRelease } from "./published-releases";

export const dockerHubImageName = "docker.io/shibbirweb/dbtablesketch";

/** The digest a tag has in a registry, or null when the registry does not have the tag. */
export type ReadDigest = (imageReference: string) => string | null;
export type CopyImage = (sourceReference: string, targetReference: string) => void;

/** The newest beta and the newest stable version among GitHub's releases, drafts left out. */
export function newestReleaseNames(
  releases: Pick<GitHubRelease, "tag_name" | "draft">[],
): string[] {
  const versions = releases
    .filter((release) => !release.draft)
    .map((release) => parseVersion(release.tag_name))
    .filter((version): version is Version => version !== null)
    .sort((left, right) => compareVersions(right, left));
  const newestBeta = versions.find((version) => version.beta !== null);
  const newestStable = versions.find((version) => version.beta === null);
  return [newestBeta, newestStable]
    .filter((version): version is Version => version !== undefined)
    .map(formatVersion);
}

/** Copies every tag that Docker Hub lacks or has differently; gives the tags it copied. */
export function copyMissingTags(
  releaseNames: string[],
  readDigest: ReadDigest,
  copyImage: CopyImage,
): string[] {
  const copiedTags: string[] = [];
  const taggedReleases = releaseNames.flatMap((releaseName) =>
    dockerTags(releaseName).map((tag) => ({ tag, releaseName })),
  );
  for (const { tag, releaseName } of taggedReleases) {
    const source = `${imageNameOf(releaseName)}:${tag}`;
    const target = `${dockerHubImageName}:${tag}`;
    const sourceDigest = readDigest(source);
    if (sourceDigest === null) {
      throw new Error(`${source} cannot be read, so there is nothing to copy to Docker Hub`);
    }
    if (readDigest(target) === sourceDigest) {
      console.log(`${target} is up to date (${sourceDigest})`);
      continue;
    }
    copyImage(source, target);
    const targetDigest = readDigest(target);
    if (targetDigest !== sourceDigest) {
      throw new Error(
        `${target} is ${targetDigest ?? "missing"} after the copy, not ${sourceDigest}`,
      );
    }
    console.log(`${target} copied (${sourceDigest})`);
    copiedTags.push(tag);
  }
  return copiedTags;
}

function runDocker(commandArguments: string[]): { isDone: boolean; output: string } {
  const finished = Bun.spawnSync(["docker", ...commandArguments], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const isDone = finished.exitCode === 0;
  return { isDone, output: (isDone ? finished.stdout : finished.stderr).toString().trim() };
}

/** A registry answers a tag it lacks and a repository it lacks in different words, so any refusal
 * counts as missing; what really is wrong shows when the copy fails. */
function readRegistryDigest(imageReference: string): string | null {
  const { isDone, output } = runDocker([
    "buildx",
    "imagetools",
    "inspect",
    imageReference,
    "--format",
    "{{json .Manifest}}",
  ]);
  if (!isDone) {
    return null;
  }
  const { digest } = JSON.parse(output) as { digest?: string };
  return digest ?? null;
}

function copyBetweenRegistries(sourceReference: string, targetReference: string): void {
  const { isDone, output } = runDocker([
    "buildx",
    "imagetools",
    "create",
    "--tag",
    targetReference,
    sourceReference,
  ]);
  if (!isDone) {
    throw new Error(`${targetReference} could not be written: ${output}`);
  }
}

if (import.meta.main) {
  try {
    const releases = await fetchGitHubJson<GitHubRelease[]>("/releases?per_page=100");
    const releaseNames = newestReleaseNames(releases);
    if (releaseNames.length === 0) {
      throw new Error("GitHub lists no published release");
    }
    console.log(`Newest releases: ${releaseNames.join(", ")}`);
    const copiedTags = copyMissingTags(releaseNames, readRegistryDigest, copyBetweenRegistries);
    console.log(copiedTags.length === 0 ? "Nothing to copy." : `Copied: ${copiedTags.join(", ")}`);
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
