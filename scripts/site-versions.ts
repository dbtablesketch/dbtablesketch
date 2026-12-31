// Which versions the GitHub Pages site has (WS-04.1, 07-site.md, Versioned builds), from the
// `v*` tags alone: the newest stable release at the root and `develop` at /next/. Until the first
// stable tag there is one build, the checkout at the root.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { latestTagged, parseVersion } from "./version";

export type SiteVersion = {
  /** Where the version is under the site's base path: "" is the root. */
  path: "" | "/next";
  /** The channel its app is built with (`PUBLIC_APP_CHANNEL`). */
  channel: string;
  /** The tag its content and app come from; null is the checkout the build runs in. */
  gitReference: string | null;
};

/** "/dbtablesketch/" and "/dbtablesketch" are the same base path; "/" is the root (""). */
export function normalizeBasePath(basePath: string): string {
  const trimmed = basePath.trim().replace(/\/+$/, "");
  if (trimmed !== "" && !trimmed.startsWith("/")) {
    throw new Error(`The base path must start with "/": ${basePath}`);
  }
  return trimmed;
}

/** The builds the tags call for. `checkoutChannel` is the channel of a site without a stable tag. */
export function siteVersionsFrom(tags: string[], checkoutChannel: string): SiteVersion[] {
  const newestStableTag = latestTagged(tags.filter((tag) => parseVersion(tag)?.beta === null)).tag;
  if (newestStableTag === null) {
    return [{ path: "", channel: checkoutChannel, gitReference: null }];
  }
  return [
    { path: "", channel: "stable", gitReference: newestStableTag },
    { path: "/next", channel: "beta", gitReference: null },
  ];
}

/** What a git command prints; one that fails throws with its message. */
export function gitOutput(repositoryRoot: string, gitArguments: string[]): string {
  const result = spawnSync("git", gitArguments, { cwd: repositoryRoot, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`git ${gitArguments.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

/**
 * The repository's `v*` tags. A shallow clone is refused: it may lack the stable tag, and the
 * build would then put `develop` at the root.
 */
export function readVersionTags(repositoryRoot: string): string[] {
  const isShallow = gitOutput(repositoryRoot, ["rev-parse", "--is-shallow-repository"]).trim();
  if (isShallow === "true") {
    throw new Error(
      "The site's versions come from the git tags, and this clone is shallow: run `git fetch --unshallow --tags` first.",
    );
  }
  return gitOutput(repositoryRoot, ["tag", "--list", "v*"]).split("\n").filter(Boolean);
}

/**
 * The docs pages a tag or a commit has (`/docs/getting-started/`), read from git, so one version's
 * build knows which pages the other has without its checkout.
 */
export function docsPagesOf(repositoryRoot: string, gitReference: string): string[] {
  const wikiFolder = "docs/wiki/";
  // -z: git would put quotes around a name with other than plain letters.
  return gitOutput(repositoryRoot, [
    "ls-tree",
    "-r",
    "-z",
    "--name-only",
    gitReference,
    "--",
    wikiFolder,
  ])
    .split("\0")
    .filter((path) => /\.mdx?$/.test(path))
    .map((path) => {
      const pageName = path.slice(wikiFolder.length).replace(/\.mdx?$/, "");
      const pagePath = pageName.replace(/(^|\/)index$/, "");
      return pagePath === "" ? "/docs/" : `/docs/${pagePath}/`;
    });
}

/**
 * Checks a tag out in a worktree of its own, in a temporary folder, and removes the worktree when
 * `useCheckout` has ended, also after a failure. An error names the tag.
 */
export function withTagCheckout<Result>(
  repositoryRoot: string,
  tag: string,
  useCheckout: (checkoutFolder: string) => Result,
): Result {
  const temporaryFolder = mkdtempSync(join(tmpdir(), "site-version-"));
  const checkoutFolder = join(temporaryFolder, "checkout");
  try {
    gitOutput(repositoryRoot, ["worktree", "add", "--detach", checkoutFolder, `refs/tags/${tag}`]);
    return useCheckout(checkoutFolder);
  } catch (error) {
    throw new Error(`The site of ${tag} could not be built: ${(error as Error).message}`, {
      cause: error,
    });
  } finally {
    // Not gitOutput: a failure here must not hide the one of the build.
    spawnSync("git", ["worktree", "remove", "--force", checkoutFolder], { cwd: repositoryRoot });
    rmSync(temporaryFolder, { recursive: true, force: true });
  }
}
