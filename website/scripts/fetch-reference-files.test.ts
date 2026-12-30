import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import {
  loadReferenceTexts,
  noReferenceTexts,
  type ReferenceTexts,
  referenceTextsFilePath,
} from "../lib/reference/load-reference-files";
import { type ReleasesFixture, runFetchShownRelease } from "./fetch-shown-release";
import {
  releaseWithReferenceFiles,
  serverReferenceText,
} from "./fixtures/release-with-reference-files";

const createdFolders: string[] = [];

afterEach(() => {
  for (const folder of createdFolders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** Runs the step on a fixture as a build does; returns its exit code, its errors and what a page reads. */
async function runOnRelease(
  fixture: ReleasesFixture,
): Promise<{ exitCode: number; printedErrors: string[]; texts: ReferenceTexts }> {
  const websiteFolder = mkdtempSync(join(tmpdir(), "fetch-reference-files-"));
  createdFolders.push(websiteFolder);
  const fixturePath = join(websiteFolder, "releases.json");
  writeFileSync(fixturePath, JSON.stringify(fixture));
  const printedErrors: string[] = [];
  const errorSpy = spyOn(console, "error").mockImplementation((...parts: unknown[]) => {
    printedErrors.push(parts.join(" "));
  });
  try {
    const exitCode = await runFetchShownRelease({
      filePath: join(websiteFolder, "shown-release.generated.json"),
      referenceFilePath: join(websiteFolder, referenceTextsFilePath),
      fixturePath,
      token: "",
      apiUrl: "https://api.github.invalid",
      isCi: true,
    });
    return { exitCode, printedErrors, texts: loadReferenceTexts(websiteFolder) };
  } finally {
    errorSpy.mockRestore();
  }
}

const openApiText = serverReferenceText("openapi-v1.json");
const mcpToolsText = serverReferenceText("mcp-tools.json");

/** The fixture with another text at the file's address than its hash was made from. */
function withChangedDownload(fixture: ReleasesFixture, fileName: string): ReleasesFixture {
  for (const downloadUrl of Object.keys(fixture.assetTexts)) {
    if (downloadUrl.endsWith(`/${fileName}`)) {
      fixture.assetTexts[downloadUrl] += "\n";
    }
  }
  return fixture;
}

describe("the descriptions of the API and the tools", () => {
  test("WS-08.1 a release with both files gives the site their texts, unchanged", async () => {
    const { exitCode, texts } = await runOnRelease(
      releaseWithReferenceFiles({
        "openapi-v1.json": openApiText,
        "mcp-tools.json": mcpToolsText,
      }),
    );

    expect(exitCode).toBe(0);
    expect(texts).toEqual({ version: "0.1.0-beta.1", openApiText, mcpToolsText });
  });

  test("WS-08.3 a release with one file gives that one, and one without any gives none and no error", async () => {
    const onlyApi = await runOnRelease(
      releaseWithReferenceFiles({ "openapi-v1.json": openApiText }),
    );
    expect(onlyApi.exitCode).toBe(0);
    expect(onlyApi.texts).toEqual({ version: "0.1.0-beta.1", openApiText, mcpToolsText: null });

    const onlyTools = await runOnRelease(
      releaseWithReferenceFiles({ "mcp-tools.json": mcpToolsText }),
    );
    expect(onlyTools.exitCode).toBe(0);
    expect(onlyTools.texts).toEqual({ version: "0.1.0-beta.1", openApiText: null, mcpToolsText });

    const neither = await runOnRelease(releaseWithReferenceFiles({}));
    expect(neither.exitCode).toBe(0);
    expect(neither.printedErrors).toEqual([]);
    expect(neither.texts).toEqual({
      version: "0.1.0-beta.1",
      openApiText: null,
      mcpToolsText: null,
    });

    const noRelease = await runOnRelease({ releases: [], assetTexts: {} });
    expect(noRelease.exitCode).toBe(0);
    expect(noRelease.texts).toEqual(noReferenceTexts);
  });

  test("WS-08.1 a file whose hash is not the one in SHA256SUMS fails the build and is named", async () => {
    for (const fileName of ["openapi-v1.json", "mcp-tools.json"]) {
      const fixture = releaseWithReferenceFiles({
        "openapi-v1.json": openApiText,
        "mcp-tools.json": mcpToolsText,
      });
      const { exitCode, printedErrors, texts } = await runOnRelease(
        withChangedDownload(fixture, fileName),
      );

      expect(exitCode).toBe(1);
      expect(printedErrors).toContain(
        `- v0.1.0-beta.1: ${fileName} has another SHA-256 than SHA256SUMS lists`,
      );
      expect(texts).toEqual(noReferenceTexts);
    }
  });

  test("WS-08.1 a file that is something else fails the build and is named", async () => {
    const { exitCode, printedErrors, texts } = await runOnRelease(
      releaseWithReferenceFiles({
        "openapi-v1.json": mcpToolsText,
        "mcp-tools.json": "<!doctype html>",
      }),
    );

    expect(exitCode).toBe(1);
    expect(printedErrors).toContain(
      "- v0.1.0-beta.1: openapi-v1.json is not an OpenAPI 3 description",
    );
    expect(printedErrors.join("\n")).toContain("- v0.1.0-beta.1: mcp-tools.json is not JSON: ");
    expect(texts).toEqual(noReferenceTexts);
  });

  test("WS-08.1 the site has no files before the step ran, and git ignores the generated one", () => {
    const websiteFolder = mkdtempSync(join(tmpdir(), "no-reference-files-"));
    createdFolders.push(websiteFolder);
    mkdirSync(dirname(join(websiteFolder, referenceTextsFilePath)), { recursive: true });
    expect(loadReferenceTexts(websiteFolder)).toEqual(noReferenceTexts);

    const ignoreCheck = spawnSync("git", ["check-ignore", "--quiet", referenceTextsFilePath], {
      cwd: join(import.meta.dir, ".."),
    });
    // Exit code 0: git ignores the path.
    expect(ignoreCheck.status).toBe(0);
  });
});
