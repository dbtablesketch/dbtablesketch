import { describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { releaseNotesFile } from "../lib/changelog/load-changelog";
import type { GitHubRelease } from "../lib/download/shown-release";
import { runFetchReleaseNotes } from "./fetch-release-notes";

async function runWith(listReleases: () => Promise<GitHubRelease[]>, isCi: boolean) {
  const folder = mkdtempSync(join(tmpdir(), "fetch-release-notes-"));
  const warnSpy = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const filePath = join(folder, "release-notes.generated.json");
    const exitCode = await runFetchReleaseNotes({ filePath, source: { listReleases }, isCi });
    return { exitCode, written: JSON.parse(readFileSync(filePath, "utf8")) as unknown[] };
  } finally {
    warnSpy.mockRestore();
    rmSync(folder, { recursive: true, force: true });
  }
}

const beta: GitHubRelease = {
  tag_name: "v0.1.0-beta.1",
  draft: false,
  prerelease: true,
  published_at: "2026-12-20T10:00:00Z",
  html_url: "https://github.com/dbtablesketch/dbtablesketch/releases/tag/v0.1.0-beta.1",
  assets: [],
  body: "### Added\n\n- Import.\n",
};

describe("fetch-release-notes", () => {
  test("WS-06.1 the notes of the published releases are written for the page", async () => {
    const { exitCode, written } = await runWith(async () => [beta], true);
    expect(exitCode).toBe(0);
    expect(written).toMatchObject([{ version: "0.1.0-beta.1", channel: "beta" }]);
  });

  test("WS-06.1 a failed request fails the build in CI and not on a laptop", async () => {
    const refuse = async () => {
      throw new Error("GitHub answered 403");
    };
    expect(await runWith(refuse, true)).toEqual({ exitCode: 1, written: [] });
    expect(await runWith(refuse, false)).toEqual({ exitCode: 0, written: [] });
  });

  test("WS-06.1 the generated file is not committed", () => {
    const ignoreCheck = spawnSync("git", ["check-ignore", "--quiet", releaseNotesFile], {
      cwd: join(import.meta.dir, ".."),
    });
    // Exit code 0: git ignores the path.
    expect(ignoreCheck.status).toBe(0);
  });
});
