import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { fixtureReleaseSource, readShownRelease } from "./fetch-shown-release";
import { fixtureSiteBuilds } from "./build-fixture-sites";

const fixtureFolder = mkdtempSync(join(tmpdir(), "build-fixture-sites-"));

afterAll(() => {
  rmSync(fixtureFolder, { recursive: true, force: true });
});

/** What a build reads of its fixture. */
async function readBuild(build: (typeof fixtureSiteBuilds)[number]) {
  const fixturePath = join(fixtureFolder, `${build.projectName}.json`);
  writeFileSync(fixturePath, JSON.stringify(build.readFixture()));
  const result = await readShownRelease(fixtureReleaseSource(fixturePath));
  if (!("shownRelease" in result)) {
    throw new Error(result.problems.join("\n"));
  }
  return result;
}

describe("fixture site builds", () => {
  test("WS-07.1 the builds show a release or none, each in its own folder", async () => {
    const shownVersions: Record<string, string | null> = {};
    for (const build of fixtureSiteBuilds) {
      shownVersions[build.projectName] = (await readBuild(build)).shownRelease?.version ?? null;
    }
    expect(shownVersions).toEqual({
      "with-release": "0.1.0-beta.1",
      "without-release": null,
      "with-reference": "0.1.0-beta.1",
      "with-one-reference": "0.1.0-beta.1",
      "with-usage-analytics": null,
    });

    const folderNames = fixtureSiteBuilds.map((build) => build.siteFolderName);
    expect(new Set(folderNames).size).toBe(folderNames.length);
    expect(folderNames).not.toContain("out");
  });

  test("WS-08.3 there is a build with neither file, with one and with both", async () => {
    const filesByProject: Record<string, [boolean, boolean]> = {};
    for (const build of fixtureSiteBuilds) {
      const { openApiText, mcpToolsText } = (await readBuild(build)).referenceTexts;
      filesByProject[build.projectName] = [openApiText !== null, mcpToolsText !== null];
    }
    expect(filesByProject).toEqual({
      "with-release": [false, false],
      "without-release": [false, false],
      "with-reference": [true, true],
      "with-one-reference": [false, true],
      "with-usage-analytics": [false, false],
    });
  });

  test("WS-11.1 one build alone has the IDs of the usage analytics", () => {
    const countedBuilds = fixtureSiteBuilds.filter((build) => build.googleIds !== undefined);
    expect(countedBuilds.map((build) => build.projectName)).toEqual(["with-usage-analytics"]);
  });
});
