// The changelog page's releases from GitHub's (WS-06.1): the notes of every published release,
// newest first. A beta's notes on GitHub hold everything since the last stable release, so the page
// shows for a beta only what the release before it did not have. Pure logic: the build step
// `scripts/fetch-release-notes.ts` reads the releases.
import { releaseTagProblem } from "../../../scripts/release/release-assets";
import { compareVersions, parseVersion } from "../../../scripts/version";
import type { GitHubRelease } from "../download/shown-release";
import { mergeGroups } from "./changelog-view";
import { type ChangelogGroup, type ChangelogRelease, parseChangelog } from "./parse-changelog";

/** A release as the page shows it. */
export type PublishedRelease = ChangelogRelease & {
  channel: "beta" | "stable";
  /** The release on GitHub. */
  notesUrl: string;
};

/** The groups of a release's notes, which are a changelog section without its heading. */
function notesGroups(notes: string, version: string, releaseDate: string): ChangelogGroup[] {
  const [release] = parseChangelog(`## [${version}] - ${releaseDate}\n\n${notes}`);
  return mergeGroups(release?.groups ?? []);
}

/** The groups without the entries that the earlier release had already, word for word. */
function withoutEarlierEntries(
  groups: readonly ChangelogGroup[],
  earlierGroups: readonly ChangelogGroup[],
): ChangelogGroup[] {
  const earlierTexts = new Set(
    earlierGroups.flatMap((group) => group.entries.map((entry) => entry.text)),
  );
  return groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter((entry) => !earlierTexts.has(entry.text)),
    }))
    .filter((group) => group.entries.length > 0);
}

/** Every published release with notes, newest first, each beta with only what is new in it. */
export function publishedReleases(releases: readonly GitHubRelease[]): PublishedRelease[] {
  const wholeReleases = releases
    .flatMap((release) => {
      const version =
        releaseTagProblem(release.tag_name) === null ? parseVersion(release.tag_name) : null;
      if (version === null || release.draft || release.published_at === null) {
        return [];
      }
      const versionText = release.tag_name.replace(/^v/, "");
      const releaseDate = release.published_at.slice(0, 10);
      return [
        {
          parsedVersion: version,
          release: {
            version: versionText,
            releaseDate,
            channel: release.prerelease ? ("beta" as const) : ("stable" as const),
            notesUrl: release.html_url,
            groups: notesGroups(release.body ?? "", versionText, releaseDate),
          },
        },
      ];
    })
    .sort((first, second) => compareVersions(second.parsedVersion, first.parsedVersion))
    .map(({ release }) => release);

  return wholeReleases
    .map((release, index) => ({
      ...release,
      groups:
        release.channel === "beta"
          ? withoutEarlierEntries(release.groups, wholeReleases[index + 1]?.groups ?? [])
          : release.groups,
    }))
    .filter((release) => release.groups.length > 0);
}
