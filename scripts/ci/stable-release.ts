// The files of the last stable release, for the checks that compare this checkout with it
// (AL-03.5, AP-11.4). The tag and its files come from GitHub, since a checkout of CI has no tags.
import { spawnSync } from "node:child_process";

import { latestTagged, parseVersion } from "../version";

const longestAnswerMilliseconds = 60_000;

/** Why there is nothing to compare with: no stable release yet, or a remote that does not answer. */
export type NoStableRelease = { kind: "no_stable_release" } | { kind: "no_answer"; reason: string };

export type StableRelease =
  | NoStableRelease
  | {
      kind: "found";
      tag: string;
      /** The paths of the files right in a folder of the release. */
      listFiles: (folder: string) => string[];
      readFile: (path: string) => string;
    };

/** The tag of the newest stable release among the names, or `null` before the first one. */
export function latestStableTag(tagNames: string[]): string | null {
  return latestTagged(tagNames.filter((name) => parseVersion(name)?.beta === null)).tag;
}

/** The tag names in what `git ls-remote --tags` prints. */
export function tagNamesIn(listedReferences: string): string[] {
  return [...listedReferences.matchAll(/\trefs\/tags\/(\S+?)(?:\^\{\})?$/gm)].map(
    ([, name]) => name ?? "",
  );
}

function runGit(folder: string, gitArguments: string[]) {
  const result = spawnSync("git", gitArguments, {
    cwd: folder,
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    timeout: longestAnswerMilliseconds,
  });
  return { hasWorked: result.status === 0, output: result.stdout ?? "", problem: result.stderr };
}

/** The last stable release of `remote`, fetched into the checkout in `folder`. */
export function fetchStableRelease(folder: string, remote: string): StableRelease {
  const listed = runGit(folder, ["ls-remote", "--tags", remote, "v*"]);
  if (!listed.hasWorked) {
    return { kind: "no_answer", reason: listed.problem };
  }
  const tag = latestStableTag(tagNamesIn(listed.output));
  if (tag === null) {
    return { kind: "no_stable_release" };
  }
  const fetched = runGit(folder, ["fetch", "--depth=1", "--no-tags", remote, `refs/tags/${tag}`]);
  if (!fetched.hasWorked) {
    return { kind: "no_answer", reason: fetched.problem };
  }
  const commit = runGit(folder, ["rev-parse", "FETCH_HEAD^{commit}"]).output.trim();
  return {
    kind: "found",
    tag,
    listFiles: (listedFolder) =>
      runGit(folder, ["ls-tree", "--name-only", commit, `${listedFolder}/`])
        .output.split("\n")
        .filter((path) => path !== ""),
    readFile: (path) => {
      const shown = runGit(folder, ["show", `${commit}:${path}`]);
      if (!shown.hasWorked) {
        throw new Error(`${path} of ${tag} cannot be read: ${shown.problem}`);
      }
      return shown.output;
    },
  };
}
