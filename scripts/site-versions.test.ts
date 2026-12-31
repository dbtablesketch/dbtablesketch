import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { docsPagesOf, readVersionTags, siteVersionsFrom, withTagCheckout } from "./site-versions";

describe("the versions of the site", () => {
  test("WS-04.1 without a tag the site is one build from the checkout with its own channel", () => {
    expect(siteVersionsFrom([], "dev")).toEqual([{ path: "", channel: "dev", gitReference: null }]);
    expect(siteVersionsFrom([], "beta")).toEqual([
      { path: "", channel: "beta", gitReference: null },
    ]);
  });

  test("WS-04.1 with betas only the site is one build from the checkout", () => {
    expect(siteVersionsFrom(["v0.1.0-beta.1", "v1.0.0-beta.2"], "dev")).toEqual(
      siteVersionsFrom([], "dev"),
    );
  });

  test("WS-04.1 with one stable tag the root is the tag and /next/ is the checkout", () => {
    expect(siteVersionsFrom(["v1.0.0-beta.2", "v1.0.0"], "dev")).toEqual([
      { path: "", channel: "stable", gitReference: "v1.0.0" },
      { path: "/next", channel: "beta", gitReference: null },
    ]);
  });

  test("WS-04.1 a newer beta leaves the newest stable tag at the root", () => {
    const tags = ["v1.10.0", "v1.11.0-beta.1", "v1.9.0", "v1.10.0-beta.3", "v2.0.0-beta.1"];
    expect(siteVersionsFrom(tags, "beta")).toEqual([
      { path: "", channel: "stable", gitReference: "v1.10.0" },
      { path: "/next", channel: "beta", gitReference: null },
    ]);
  });

  test("WS-04.1 a tag that is no version of ours is no stable release", () => {
    expect(siteVersionsFrom(["1.0.0", "v1.0", "v1.0.0-rc.1", "version-1"], "dev")).toEqual(
      siteVersionsFrom([], "dev"),
    );
  });
});

describe("the tags and the checkout of one", () => {
  let temporaryFolder = "";
  let repositoryFolder = "";

  function git(folder: string, ...gitArguments: string[]): string {
    const identity = ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.com"];
    const result = spawnSync("git", [...identity, ...gitArguments], {
      cwd: folder,
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(result.stderr);
    }
    return result.stdout;
  }

  function commitChangelog(text: string): void {
    writeFileSync(join(repositoryFolder, "CHANGELOG.md"), text);
    git(repositoryFolder, "add", "CHANGELOG.md");
    git(repositoryFolder, "commit", "--quiet", "--no-gpg-sign", "-m", text);
  }

  beforeEach(() => {
    temporaryFolder = mkdtempSync(join(tmpdir(), "site-versions-test-"));
    repositoryFolder = join(temporaryFolder, "repository");
    mkdirSync(repositoryFolder);
    git(repositoryFolder, "init", "--quiet");
    commitChangelog("stable");
    git(repositoryFolder, "tag", "--no-sign", "v1.0.0");
    git(repositoryFolder, "tag", "--no-sign", "nightly");
    commitChangelog("newer");
  });

  afterEach(() => {
    rmSync(temporaryFolder, { recursive: true, force: true });
  });

  test("WS-04.1 the version tags are read from the repository", () => {
    expect(readVersionTags(repositoryFolder)).toEqual(["v1.0.0"]);
  });

  test("WS-04.1 a shallow clone is refused, since the stable tag may be missing in it", () => {
    const shallowFolder = join(temporaryFolder, "shallow");
    git(temporaryFolder, "clone", "--quiet", "--depth=1", `file://${repositoryFolder}`, "shallow");
    expect(() => readVersionTags(shallowFolder)).toThrow("shallow");
  });

  test("WS-04.1 a tag is checked out as it is, and its worktree is gone afterwards", () => {
    let usedFolder = "";
    const changelog = withTagCheckout(repositoryFolder, "v1.0.0", (checkoutFolder) => {
      usedFolder = checkoutFolder;
      return readFileSync(join(checkoutFolder, "CHANGELOG.md"), "utf8");
    });
    expect(changelog).toBe("stable");
    expect(existsSync(usedFolder)).toBe(false);
    expect(git(repositoryFolder, "worktree", "list").trim().split("\n")).toHaveLength(1);
  });

  test("WS-04.1 a build of a tag that fails names the tag and leaves no worktree", () => {
    expect(() =>
      withTagCheckout(repositoryFolder, "v1.0.0", () => {
        throw new Error("no such component");
      }),
    ).toThrow("The site of v1.0.0 could not be built: no such component");
    expect(() => withTagCheckout(repositoryFolder, "v9.0.0", () => "")).toThrow("v9.0.0");
    expect(git(repositoryFolder, "worktree", "list").trim().split("\n")).toHaveLength(1);
  });

  test("WS-04.1 the docs pages of a tag are read from git, a folder's index as the folder", () => {
    const editorFolder = join(repositoryFolder, "docs", "wiki", "editor");
    mkdirSync(editorFolder, { recursive: true });
    for (const fileName of ["../index.md", "index.md", "canvas.mdx", "meta.json"]) {
      writeFileSync(join(editorFolder, fileName), fileName);
    }
    git(repositoryFolder, "add", "docs");
    git(repositoryFolder, "commit", "--quiet", "--no-gpg-sign", "-m", "docs");
    git(repositoryFolder, "tag", "--no-sign", "v9.0.0");
    rmSync(join(repositoryFolder, "docs"), { recursive: true });
    expect(docsPagesOf(repositoryFolder, "refs/tags/v9.0.0").sort()).toEqual([
      "/docs/",
      "/docs/editor/",
      "/docs/editor/canvas/",
    ]);
  });
});
