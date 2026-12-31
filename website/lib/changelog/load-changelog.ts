import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { contentRoot } from "@/lib/content-root";

import { mergeGroups } from "./changelog-view";
import { type ChangelogRelease, parseChangelog } from "./parse-changelog";
import type { PublishedRelease } from "./release-notes";

/** The file `scripts/fetch-release-notes.ts` writes, from the website's folder. */
export const releaseNotesFile = join("lib", "changelog", "release-notes.generated.json");

/** A release from GitHub, or a section of `CHANGELOG.md`, which has no channel and no link. */
export type ShownChangelogRelease = ChangelogRelease &
  Partial<Pick<PublishedRelease, "channel" | "notesUrl">>;

/**
 * The published releases the build read from GitHub, or `CHANGELOG.md` before the first release and
 * where GitHub could not be asked, so the page is never empty.
 */
export function loadChangelog(): ShownChangelogRelease[] {
  const notesPath = join(process.cwd(), releaseNotesFile);
  const published = existsSync(notesPath)
    ? (JSON.parse(readFileSync(notesPath, "utf8")) as PublishedRelease[])
    : [];
  if (published.length > 0) {
    return published;
  }
  const changelogPath = join(contentRoot(), "CHANGELOG.md");
  const releases = existsSync(changelogPath)
    ? parseChangelog(readFileSync(changelogPath, "utf8"))
    : [];
  return releases.map((release) => ({ ...release, groups: mergeGroups(release.groups) }));
}
