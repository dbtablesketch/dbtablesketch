import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { contractFile } from "./schema-patch-contract";
import { patchesRefusedBy, readStablePatches, validPatchFolder } from "./stable-patch-fixtures";
import { latestStableTag, tagNamesIn } from "./stable-release";

const repositoryRoot = join(import.meta.dir, "..", "..");
const scratchFolder = mkdtempSync(join(tmpdir(), "stable-patch-fixtures-"));

afterAll(() => {
  rmSync(scratchFolder, { recursive: true, force: true });
});

function runGit(folder: string, ...gitArguments: string[]) {
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
  const result = spawnSync("git", [...identity, ...gitArguments], {
    cwd: folder,
    encoding: "utf8",
  });
  expect(result.status, result.stderr).toBe(0);
}

/** A repository in the scratch folder with one commit that holds the files. */
function makeRepository(name: string, files: Record<string, string>): string {
  const folder = join(scratchFolder, name);
  mkdirSync(join(folder, validPatchFolder), { recursive: true });
  runGit(folder, "init", "--quiet");
  for (const [path, text] of Object.entries(files)) {
    writeFileSync(join(folder, path), text);
  }
  runGit(folder, "add", ".");
  runGit(folder, "commit", "--quiet", "--allow-empty", "--no-gpg-sign", "-m", "first");
  return folder;
}

test("AL-03.5 the last stable release is the newest tag that is no beta", () => {
  expect(latestStableTag([])).toBeNull();
  expect(latestStableTag(["v0.1.0-beta.1", "v0.5.0-beta.3", "vscode"])).toBeNull();
  expect(latestStableTag(["v1.9.0", "v1.10.0", "v1.2.0", "v2.0.0-beta.1"])).toBe("v1.10.0");
  const listed =
    "1a2b\trefs/tags/v1.0.0\n3c4d\trefs/tags/v1.0.0^{}\n5e6f\trefs/tags/v1.1.0-beta.1\n";
  expect(tagNamesIn(listed)).toEqual(["v1.0.0", "v1.0.0", "v1.1.0-beta.1"]);
});

test("AL-03.5 before the first stable release there is nothing to compare with", () => {
  const remote = makeRepository("only-betas", {});
  runGit(remote, "tag", "v0.5.0-beta.1");
  const checkout = makeRepository("checkout-of-betas", {});
  expect(readStablePatches(checkout, remote)).toEqual({ kind: "no_stable_release" });
});

test("AL-03.5 the patches are those of the stable tag, not of what came after it", () => {
  const patchPath = join(validPatchFolder, "table.add.json");
  const remote = makeRepository("with-a-release", { [patchPath]: '{"ops":[]}' });
  runGit(remote, "tag", "v1.0.0");
  writeFileSync(join(remote, patchPath), '{"ops":["changed"]}');
  runGit(remote, "commit", "--quiet", "--no-gpg-sign", "-am", "second");
  runGit(remote, "tag", "v1.1.0-beta.1");
  const checkout = makeRepository("checkout-of-a-release", {});
  expect(readStablePatches(checkout, remote)).toEqual({
    kind: "found",
    tag: "v1.0.0",
    patches: [{ fileName: "table.add.json", text: '{"ops":[]}' }],
  });
});

test("AL-03.5 a stable release without patches fails instead of passing unnoticed", () => {
  const remote = makeRepository("release-without-patches", {});
  runGit(remote, "tag", "v1.0.0");
  const checkout = makeRepository("checkout-without-patches", {});
  expect(() => readStablePatches(checkout, remote)).toThrow("v1.0.0 has no patches");
});

test("AL-03.5 a remote that does not answer is told apart from one without a release", () => {
  const checkout = makeRepository("checkout-alone", {});
  const answer = readStablePatches(checkout, join(scratchFolder, "missing"));
  expect(answer.kind).toBe("no_answer");
});

test("AL-03.5 a patch the contract no longer takes is named", () => {
  const contract = JSON.parse(readFileSync(join(repositoryRoot, contractFile), "utf8")) as object;
  const folder = join(repositoryRoot, validPatchFolder);
  const patches = readdirSync(folder).map((fileName) => ({
    fileName,
    text: readFileSync(join(folder, fileName), "utf8"),
  }));
  expect(patches.length).toBeGreaterThan(0);
  expect(patchesRefusedBy(contract, patches)).toEqual([]);
  const removed = { fileName: "table.paint.json", text: '{"ops":[{"op":"table.paint"}]}' };
  expect(patchesRefusedBy(contract, [...patches, removed])).toEqual([
    expect.stringContaining("table.paint.json: "),
  ]);
});
