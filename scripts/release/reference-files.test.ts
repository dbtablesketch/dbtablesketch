import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  copyReferenceFiles,
  referenceFileProblem,
  referenceFiles,
  referenceFolderProblems,
} from "./reference-files";

const repositoryRoot = join(import.meta.dir, "..", "..");
const scratchFolder = mkdtempSync(join(tmpdir(), "reference-files-"));

afterAll(() => {
  rmSync(scratchFolder, { recursive: true, force: true });
});

function newFolder(): string {
  return mkdtempSync(join(scratchFolder, "release-"));
}

function runReleaseAssets(args: string[]): { exitCode: number | null; errors: string } {
  const result = spawnSync("bun", ["scripts/release/release-assets.ts", ...args], {
    cwd: repositoryRoot,
    encoding: "utf8",
  });
  return { exitCode: result.status, errors: result.stderr };
}

describe("the descriptions of the API and the tools in a release", () => {
  test("WS-08.1 a beta without server files has both, byte for byte, in its SHA256SUMS", () => {
    const folder = newFolder();
    const manifestRun = runReleaseAssets([
      "manifest",
      folder,
      "--version",
      "0.5.0-beta.1",
      "--channel",
      "beta",
      "--date",
      "2026-12-30",
    ]);
    expect(manifestRun).toEqual({ exitCode: 0, errors: "" });
    expect(runReleaseAssets(["sums", folder]).exitCode).toBe(0);

    expect(readdirSync(folder).sort()).toEqual([
      "SHA256SUMS",
      "mcp-tools.json",
      "openapi-v1.json",
      "release-manifest.json",
    ]);
    const sumsText = readFileSync(join(folder, "SHA256SUMS"), "utf8");
    for (const { fileName, sourcePath } of referenceFiles) {
      const sourceBytes = readFileSync(join(repositoryRoot, sourcePath));
      expect(readFileSync(join(folder, fileName)).equals(sourceBytes)).toBe(true);
      const sha256 = new Bun.CryptoHasher("sha256").update(sourceBytes).digest("hex");
      expect(sumsText).toContain(`${sha256}  ${fileName}\n`);
    }
    // The manifest names the server's archives alone, which the Download page lists.
    const manifest = JSON.parse(readFileSync(join(folder, "release-manifest.json"), "utf8")) as {
      archives: unknown[];
    };
    expect(manifest.archives).toEqual([]);
    expect(runReleaseAssets(["verify", folder])).toEqual({ exitCode: 0, errors: "" });

    rmSync(join(folder, "openapi-v1.json"));
    const verifyRun = runReleaseAssets(["verify", folder]);
    expect(verifyRun.exitCode).toBe(1);
    expect(verifyRun.errors).toContain("openapi-v1.json is not in the release");
  });

  test("WS-08.1 a downloaded file with other bytes than the tag's is found", () => {
    const folder = newFolder();
    copyReferenceFiles(folder);
    expect(referenceFolderProblems(folder)).toEqual([]);
    writeFileSync(join(folder, "mcp-tools.json"), '{ "tools": [] }');
    expect(referenceFolderProblems(folder)).toEqual([
      "mcp-tools.json differs from crates/dbtablesketch-server/mcp/tools.json of the release's commit",
    ]);
  });

  test("WS-08.1 a file that is not what its name says is told in a sentence that names it", () => {
    const problemOf = (fileName: "openapi-v1.json" | "mcp-tools.json", document: unknown) =>
      referenceFileProblem(fileName, JSON.stringify(document));

    expect(referenceFileProblem("openapi-v1.json", "Not Found")).toStartWith(
      "openapi-v1.json is not JSON: ",
    );
    expect(problemOf("openapi-v1.json", null)).toBe(
      "openapi-v1.json is not an OpenAPI 3 description",
    );
    expect(problemOf("openapi-v1.json", { swagger: "2.0", paths: {} })).toBe(
      "openapi-v1.json is not an OpenAPI 3 description",
    );
    expect(problemOf("openapi-v1.json", { openapi: "3.1.1", paths: {} })).toBe(
      "openapi-v1.json describes no route",
    );
    expect(problemOf("openapi-v1.json", { openapi: "3.1.1", paths: { "/v1/diagrams": {} } })).toBe(
      'openapi-v1.json has no route at the path "/v1/diagrams"',
    );

    const tool = {
      name: "list_diagrams",
      title: "List diagrams",
      description: "Lists the diagrams.",
      scope: "read",
      inputSchema: { type: "object" },
      errorCodes: ["busy"],
    };
    expect(problemOf("mcp-tools.json", { tools: [tool] })).toBeNull();
    expect(problemOf("mcp-tools.json", [tool])).toBe("mcp-tools.json is not a list of tools");
    expect(problemOf("mcp-tools.json", { tools: [] })).toBe("mcp-tools.json describes no tool");
    expect(problemOf("mcp-tools.json", { tools: [tool, { ...tool, scope: undefined }] })).toBe(
      "mcp-tools.json has no whole tool at place 2",
    );
  });
});
