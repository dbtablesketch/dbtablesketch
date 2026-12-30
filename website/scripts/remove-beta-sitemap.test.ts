import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { removeSitemapOfBeta } from "./remove-beta-sitemap";

const createdFolders: string[] = [];

afterEach(() => {
  for (const folder of createdFolders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

function builtSite(fileNames: string[]): string {
  const siteFolder = mkdtempSync(join(tmpdir(), "remove-beta-sitemap-"));
  createdFolders.push(siteFolder);
  for (const fileName of fileNames) {
    writeFileSync(join(siteFolder, fileName), "");
  }
  return siteFolder;
}

const siteFiles = ["index.html", "llms.txt", "robots.txt", "sitemap.xml"];

test("WS-04.4 the beta's site has no sitemap and no robots.txt that names one", () => {
  const siteFolder = builtSite(siteFiles);
  expect(removeSitemapOfBeta({ siteFolder, channel: "beta" })).toBe(true);
  expect(readdirSync(siteFolder).sort()).toEqual(["index.html", "llms.txt"]);
});

test("WS-04.4 the stable site, and the one of a single version, keep every file", () => {
  for (const channel of ["stable", null] as const) {
    const siteFolder = builtSite(siteFiles);
    expect(removeSitemapOfBeta({ siteFolder, channel })).toBe(false);
    expect(readdirSync(siteFolder).sort()).toEqual(siteFiles);
  }
});

test("a beta's build without a sitemap fails, since the file is then somewhere else", () => {
  const siteFolder = builtSite(["index.html"]);
  expect(() => removeSitemapOfBeta({ siteFolder, channel: "beta" })).toThrow("sitemap.xml");
});
