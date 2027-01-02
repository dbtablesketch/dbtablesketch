import { describe, expect, test } from "bun:test";

import type { GitHubRelease } from "../download/shown-release";
import { publishedReleases } from "./release-notes";

function gitHubRelease(tag: string, body: string, changes: Partial<GitHubRelease> = {}) {
  return {
    tag_name: tag,
    draft: false,
    prerelease: tag.includes("-beta."),
    published_at: "2026-12-20T10:00:00Z",
    html_url: `https://github.com/dbtablesketch/dbtablesketch/releases/tag/${tag}`,
    assets: [],
    body,
    ...changes,
  } satisfies GitHubRelease;
}

const firstBeta = gitHubRelease("v0.1.0-beta.1", "### Added\n\n- Import.\n- Export.\n");
const secondBeta = gitHubRelease(
  "v0.1.0-beta.2",
  "### Added\n\n- Templates.\n- Import.\n\n### Fixed\n\n- Undo.\n\n### Added\n\n- Export.\n",
);

const textsOf = (release: ReturnType<typeof publishedReleases>[number] | undefined) =>
  release?.groups.map(
    (group) => `${group.heading}: ${group.entries.map(({ text }) => text).join(" ")}`,
  );

describe("published releases", () => {
  test("WS-06.1 a beta lists only what the release before it did not have, newest first", () => {
    const releases = publishedReleases([firstBeta, secondBeta]);
    expect(releases.map(({ version, channel }) => [version, channel])).toEqual([
      ["0.1.0-beta.2", "beta"],
      ["0.1.0-beta.1", "beta"],
    ]);
    expect(textsOf(releases[0])).toEqual(["Added: Templates.", "Fixed: Undo."]);
    expect(textsOf(releases[1])).toEqual(["Added: Import. Export."]);
    expect(releases[0]?.releaseDate).toBe("2026-12-20");
    expect(releases[0]?.notesUrl).toEndWith("/releases/tag/v0.1.0-beta.2");
  });

  test("WS-06.1 a stable release lists everything in its notes", () => {
    const stable = gitHubRelease("v0.1.0", "### Added\n\n- Templates.\n- Import.\n- Export.\n");
    const [newest] = publishedReleases([secondBeta, stable, firstBeta]);
    expect(newest?.version).toBe("0.1.0");
    expect(newest?.channel).toBe("stable");
    expect(textsOf(newest)).toEqual(["Added: Templates. Import. Export."]);
  });

  test("WS-06.1 drafts, other tags and releases without notes are left out", () => {
    const releases = publishedReleases([
      gitHubRelease("v0.1.0-beta.3", "### Added\n\n- Secret.\n", { draft: true }),
      gitHubRelease("nightly", "### Added\n\n- Nightly.\n"),
      gitHubRelease("v0.1.0-beta.2", ""),
      firstBeta,
    ]);
    expect(releases.map(({ version }) => version)).toEqual(["0.1.0-beta.1"]);
  });
});
