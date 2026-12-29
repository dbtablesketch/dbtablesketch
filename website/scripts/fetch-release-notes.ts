// Reads the notes of every GitHub release for the changelog page before `next build` (WS-06.1) and
// writes them to lib/changelog/release-notes.generated.json, so a release shows there as soon as
// the site is built after it (release.yml starts that build).
//
//     bun scripts/fetch-release-notes.ts
//
// Reads GitHub's Releases API (with GITHUB_TOKEN as a bearer token when set), or the fixture file
// SITE_RELEASES_FIXTURE names, as scripts/fetch-shown-release.ts does. A failed request in CI fails
// the build; on a laptop it writes an empty list, and the page shows CHANGELOG.md instead.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { releaseNotesFile } from "../lib/changelog/load-changelog";
import { type PublishedRelease, publishedReleases } from "../lib/changelog/release-notes";
import {
  fixtureReleaseSource,
  gitHubReleaseSource,
  type ReleaseSource,
} from "./fetch-shown-release";

/** Runs the step; returns the exit code. */
export async function runFetchReleaseNotes({
  filePath,
  source,
  isCi,
}: {
  filePath: string;
  source: Pick<ReleaseSource, "listReleases">;
  isCi: boolean;
}): Promise<number> {
  let releases: PublishedRelease[] = [];
  let exitCode = 0;
  try {
    releases = publishedReleases(await source.listReleases());
    console.log(`The changelog shows ${releases.length} releases.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `Could not read the release notes (${message}); the changelog shows CHANGELOG.md.`,
    );
    exitCode = isCi ? 1 : 0;
  }
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(releases, null, 2)}\n`);
  return exitCode;
}

if (import.meta.main) {
  const fixturePath = process.env.SITE_RELEASES_FIXTURE ?? "";
  process.exitCode = await runFetchReleaseNotes({
    filePath: join(import.meta.dir, "..", releaseNotesFile),
    source:
      fixturePath === ""
        ? gitHubReleaseSource({
            token: process.env.GITHUB_TOKEN ?? "",
            apiUrl: process.env.GITHUB_API_URL ?? "https://api.github.com",
          })
        : fixtureReleaseSource(fixturePath),
    isCi: (process.env.CI ?? "") !== "" && process.env.CI !== "false",
  });
}
