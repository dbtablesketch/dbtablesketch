// From 1.0.0 on a patch of version 1 keeps working (AL-03.5): the valid patches of the last stable
// release (`packages/core-protocol/fixtures/schema-patch/valid/` at its tag) must still pass the
// contract and the core of this checkout. Before the first stable release there is nothing to
// compare with. The tag and its files come from GitHub, since a checkout of CI has no tags; when it
// does not answer, the check warns and passes, so that a pull request does not fail for it.
//
//     bun scripts/ci/stable-patch-fixtures.ts
//
// AC: AL-03.5
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import Ajv2020 from "ajv/dist/2020";

import { latestTagged, parseVersion } from "../version";
import { contractFile } from "./schema-patch-contract";

const repositoryRoot = join(import.meta.dir, "..", "..");

/** Where a release has its valid patches, relative to the repository root. */
export const validPatchFolder = "packages/core-protocol/fixtures/schema-patch/valid";

/** Where the release's patches are written for the core's test (ignored by git). */
const releasedPatchFolder = join(repositoryRoot, "target", "stable-patch-fixtures");

const longestAnswerMilliseconds = 60_000;

export type PatchFile = { fileName: string; text: string };

export type StablePatches =
  | { kind: "no_stable_release" }
  | { kind: "no_answer"; reason: string }
  | { kind: "found"; tag: string; patches: PatchFile[] };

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

/** The valid patches of the last stable release of `remote`, read through the checkout in `folder`. */
export function readStablePatches(folder: string, remote: string): StablePatches {
  const listed = runGit(folder, ["ls-remote", "--tags", remote, "v*"]);
  if (!listed.hasWorked) {
    return { kind: "no_answer", reason: listed.problem };
  }
  const tag = latestStableTag(tagNamesIn(listed.output));
  if (tag === null) {
    return { kind: "no_stable_release" };
  }
  const reference = `refs/tags/${tag}`;
  const fetched = runGit(folder, ["fetch", "--depth=1", "--no-tags", remote, reference]);
  if (!fetched.hasWorked) {
    return { kind: "no_answer", reason: fetched.problem };
  }
  const paths = runGit(folder, ["ls-tree", "--name-only", "FETCH_HEAD", `${validPatchFolder}/`])
    .output.split("\n")
    .filter((path) => path.endsWith(".json"));
  if (paths.length === 0) {
    throw new Error(`${tag} has no patches in ${validPatchFolder}, so nothing can be compared.`);
  }
  const patches = paths.map((path) => {
    const shown = runGit(folder, ["show", `FETCH_HEAD:${path}`]);
    if (!shown.hasWorked) {
      throw new Error(`${path} of ${tag} cannot be read: ${shown.problem}`);
    }
    return { fileName: basename(path), text: shown.output };
  });
  return { kind: "found", tag, patches };
}

/** Each patch the contract refuses, with the reason. */
export function patchesRefusedBy(contract: object, patches: PatchFile[]): string[] {
  const ajv = new Ajv2020({ strict: true, allowUnionTypes: true });
  const isTaken = ajv.compile(contract);
  return patches.flatMap(({ fileName, text }) =>
    isTaken(JSON.parse(text)) ? [] : [`${fileName}: ${ajv.errorsText(isTaken.errors)}`],
  );
}

/** Whether this checkout's core takes every patch of the folder. */
function isTakenByCore(folder: string): boolean {
  const result = Bun.spawnSync(
    [
      "cargo",
      "test",
      "-p",
      "dbtablesketch-core",
      "--locked",
      "--test",
      "schema_patch_fixtures",
      "--",
      "--exact",
      "every_valid_patch_is_taken",
    ],
    {
      cwd: repositoryRoot,
      env: { ...process.env, VALID_SCHEMA_PATCHES: folder },
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  return result.exitCode === 0;
}

if (import.meta.main) {
  const stable = readStablePatches(repositoryRoot, "origin");
  if (stable.kind === "no_stable_release") {
    console.log("There is no stable release yet, so there is nothing to compare with.");
    process.exit(0);
  }
  if (stable.kind === "no_answer") {
    const reason = stable.reason.trim().replaceAll("\n", " ");
    console.log(`::warning::The last stable release's patches were not compared: ${reason}`);
    process.exit(0);
  }
  const contract = JSON.parse(readFileSync(join(repositoryRoot, contractFile), "utf8")) as object;
  const refused = patchesRefusedBy(contract, stable.patches);
  if (refused.length > 0) {
    console.error(`The contract refuses patches that ${stable.tag} took:\n${refused.join("\n")}`);
    process.exit(1);
  }
  rmSync(releasedPatchFolder, { recursive: true, force: true });
  mkdirSync(releasedPatchFolder, { recursive: true });
  for (const { fileName, text } of stable.patches) {
    writeFileSync(join(releasedPatchFolder, fileName), text);
  }
  if (!isTakenByCore(releasedPatchFolder)) {
    console.error(`The core refuses a patch that ${stable.tag} took.`);
    process.exit(1);
  }
  console.log(
    `The contract and the core take the ${stable.patches.length} patches of ${stable.tag}.`,
  );
}
