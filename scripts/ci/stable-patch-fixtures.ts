// From 1.0.0 on a patch of version 1 keeps working (AL-03.5): the valid patches of the last stable
// release (`packages/core-protocol/fixtures/schema-patch/valid/` at its tag) must still pass the
// contract and the core of this checkout. Before the first stable release there is nothing to
// compare with. When GitHub does not give the release (`stable-release.ts`), the check warns and
// passes, so that a pull request does not fail for it.
//
//     bun scripts/ci/stable-patch-fixtures.ts
//
// AC: AL-03.5
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import Ajv2020 from "ajv/dist/2020";

import { contractFile } from "./schema-patch-contract";
import { fetchStableRelease, type NoStableRelease } from "./stable-release";

const repositoryRoot = join(import.meta.dir, "..", "..");

/** Where a release has its valid patches, relative to the repository root. */
export const validPatchFolder = "packages/core-protocol/fixtures/schema-patch/valid";

/** Where the release's patches are written for the core's test (ignored by git). */
const releasedPatchFolder = join(repositoryRoot, "target", "stable-patch-fixtures");

export type PatchFile = { fileName: string; text: string };

export type StablePatches = NoStableRelease | { kind: "found"; tag: string; patches: PatchFile[] };

/** The valid patches of the last stable release of `remote`, read through the checkout in `folder`. */
export function readStablePatches(folder: string, remote: string): StablePatches {
  const release = fetchStableRelease(folder, remote);
  if (release.kind !== "found") {
    return release;
  }
  const { tag, listFiles, readFile } = release;
  const paths = listFiles(validPatchFolder).filter((path) => path.endsWith(".json"));
  if (paths.length === 0) {
    throw new Error(`${tag} has no patches in ${validPatchFolder}, so nothing can be compared.`);
  }
  const patches = paths.map((path) => ({ fileName: basename(path), text: readFile(path) }));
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
