import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { workspaceVersion } from "../version";
import {
  addReleaseFile,
  everyFieldFile,
  readReleaseFileNames,
  releaseFileName,
  releasesWithoutFile,
} from "./release-files";

const repositoryRoot = join(import.meta.dir, "..", "..");
const scratchFolder = mkdtempSync(join(tmpdir(), "release-files-"));

afterAll(() => {
  rmSync(scratchFolder, { recursive: true, force: true });
});

describe("DR-08.3 a diagram file of each release", () => {
  test("DR-08.3 the workspace's version has its file, so a release cannot forget it", () => {
    const version = workspaceVersion(readFileSync(join(repositoryRoot, "Cargo.toml"), "utf8"));
    expect(releasesWithoutFile([version], readReleaseFileNames())).toEqual([]);
  });

  test("DR-08.3 releases without a file are named, by version or by tag", () => {
    const fileNames = ["0.1.0-beta.1.dbts.json", "0.1.0.dbts.json"];
    expect(releasesWithoutFile(["v0.1.0-beta.1", "0.1.0"], fileNames)).toEqual([]);
    expect(releasesWithoutFile(["v0.1.0-beta.1", "v0.1.0-beta.2", "1.0.0"], fileNames)).toEqual([
      "v0.1.0-beta.2",
      "1.0.0",
    ]);
    expect(() => releaseFileName("../valid/blog")).toThrow("is not a version");
  });

  test("DR-08.3 add copies the every-field file and never changes a release's file", () => {
    const sourcePath = join(scratchFolder, everyFieldFile);
    mkdirSync(dirname(sourcePath), { recursive: true });
    writeFileSync(sourcePath, "first\n");
    const path = addReleaseFile("0.2.0-beta.1", scratchFolder);
    expect(path).toBe("packages/file-format/fixtures/releases/0.2.0-beta.1.dbts.json");
    expect(readFileSync(join(scratchFolder, path), "utf8")).toBe("first\n");
    expect(addReleaseFile("0.2.0-beta.1", scratchFolder)).toBe(path);

    writeFileSync(sourcePath, "second\n");
    expect(() => addReleaseFile("0.2.0-beta.1", scratchFolder)).toThrow("never changes");
    expect(readFileSync(join(scratchFolder, path), "utf8")).toBe("first\n");
    addReleaseFile("0.2.0-beta.2", scratchFolder);
    expect(readReleaseFileNames(scratchFolder)).toEqual([
      "0.2.0-beta.1.dbts.json",
      "0.2.0-beta.2.dbts.json",
    ]);
  });
});
