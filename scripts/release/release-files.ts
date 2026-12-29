// The diagram file of each release (DR-08.3): `packages/file-format/fixtures/releases/` has one
// `.dbts.json` for every published version, as that version's writer gives it, and both readers
// open them all. The file is `valid/every-field.dbts.json` as it stood at the release.
//
//     bun scripts/release/release-files.ts add <version>
//     bun scripts/release/release-files.ts missing <version or tag>...
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { formatVersion, parseVersion } from "../version";

const repositoryRoot = join(import.meta.dir, "..", "..");

export const releaseFilesFolder = "packages/file-format/fixtures/releases";
export const everyFieldFile = "packages/file-format/fixtures/valid/every-field.dbts.json";

/** The file of a version or a tag: `0.1.0-beta.1` and `v0.1.0-beta.1` have the same one. */
export function releaseFileName(versionOrTag: string): string {
  const version = parseVersion(versionOrTag);
  if (version === null) {
    throw new Error(`${versionOrTag} is not a version`);
  }
  return `${formatVersion(version)}.dbts.json`;
}

/** The versions or tags that have no file among `fileNames`. */
export function releasesWithoutFile(versionsOrTags: string[], fileNames: string[]): string[] {
  return versionsOrTags.filter(
    (versionOrTag) => !fileNames.includes(releaseFileName(versionOrTag)),
  );
}

export function readReleaseFileNames(root: string = repositoryRoot): string[] {
  return readdirSync(join(root, releaseFilesFolder)).sort();
}

/** Copies today's every-field file as the one of `version`, and gives its path. */
export function addReleaseFile(version: string, root: string = repositoryRoot): string {
  const path = `${releaseFilesFolder}/${releaseFileName(version)}`;
  const content = readFileSync(join(root, everyFieldFile));
  if (existsSync(join(root, path))) {
    if (!readFileSync(join(root, path)).equals(content)) {
      throw new Error(
        `${path} is there already with other content; a release's file never changes`,
      );
    }
    return path;
  }
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
  return path;
}

function main([command, ...versions]: string[]): void {
  if (versions.length === 0) {
    throw new Error("Give a command and a version: add <version>, missing <version>...");
  }
  switch (command) {
    case "add":
      for (const version of versions) {
        console.log(`Added ${addReleaseFile(version)}`);
      }
      return;
    case "missing": {
      const missing = releasesWithoutFile(versions, readReleaseFileNames());
      if (missing.length > 0) {
        throw new Error(
          `No file in ${releaseFilesFolder} for: ${missing.join(", ")}. Add ${everyFieldFile} as it stands at the release's tag.`,
        );
      }
      console.log(`Every one of the ${versions.length} releases has its file.`);
      return;
    }
    default:
      throw new Error("Commands: add <version>, missing <version>...");
  }
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
