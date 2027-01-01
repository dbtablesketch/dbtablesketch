import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  buildAppAndFindDesignPreview,
  designPreviewFolder,
  designPreviewInBinary,
  designPreviewMarkers,
  designPreviewTraces,
  flagBuilds,
  publishedAppTraces,
  serverTexts,
  siteAppFolders,
} from "./design-preview-flag";

const repositoryFolder = join(import.meta.dir, "..");
const scratchFolder = mkdtempSync(join(tmpdir(), "design-preview-flag-"));

afterAll(() => rmSync(scratchFolder, { recursive: true, force: true }));

/** A small built app: files by their path in the build, and the client manifest's sources. */
function writeBuild(buildName: string, builtFiles: Record<string, string>, sources: string[]) {
  const buildFolder = join(scratchFolder, buildName);
  for (const [builtPath, text] of Object.entries(builtFiles)) {
    const file = join(buildFolder, builtPath);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text);
  }
  const clientManifestPath = join(scratchFolder, `${buildName}-manifest.json`);
  const manifest = Object.fromEntries(sources.map((source) => [source, { src: source }]));
  writeFileSync(clientManifestPath, JSON.stringify(manifest));
  return { buildFolder, clientManifestPath };
}

describe("design preview flag", () => {
  test("a build without the preview's files, text or modules has no traces", () => {
    const build = writeBuild(
      "clean",
      {
        "index.html": "<html></html>",
        "_app/immutable/nodes/3.js": 'const id="blog";',
        // A template of the start page, which has a sample's id and name.
        "_app/immutable/chunks/b.js":
          'const template={id:"online-shop",name:"Online shop",summary:"A catalog",dialect:"postgresql"};',
      },
      ["src/routes/d/[id]/+page.svelte"],
    );
    expect(designPreviewTraces(build.buildFolder, build.clientManifestPath)).toEqual([]);
  });

  test("the list of samples, their text, a preview file name and a preview module are each found", () => {
    const build = writeBuild(
      "with-preview",
      {
        "_app/immutable/chunks/a.js":
          "const samples=[{id:`online-shop`,name:`Online shop`,dialect:`PostgreSQL`}];",
        "_app/immutable/chunks/c.js": 'const comment="People who can sign in and order";',
        "_app/immutable/chunks/preview-editor.b.js": "export{};",
      },
      [`${designPreviewFolder}preview-editor.svelte`],
    );
    expect(designPreviewTraces(build.buildFolder, build.clientManifestPath)).toEqual(
      [
        "_app/immutable/chunks/a.js: has the list of samples",
        '_app/immutable/chunks/c.js: has "People who can sign in and order"',
        "_app/immutable/chunks/preview-editor.b.js: a design preview file",
        `client manifest: ${designPreviewFolder}preview-editor.svelte`,
      ].sort(),
    );
  });

  test("every marker is in the preview's source, so the check can find it", () => {
    const appFolder = join(repositoryFolder, "apps", "web");
    const previewFiles = readdirSync(join(appFolder, designPreviewFolder), {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name));
    const previewSource = previewFiles.map((file) => readFileSync(file, "utf8")).join("\n");
    for (const marker of designPreviewMarkers) {
      expect(previewSource, marker).toContain(marker);
    }
  });

  for (const { text, source } of serverTexts) {
    test(`AI-01.4 AC-07.1 RT-08.6 RT-09.1 a server's text "${text}" is in its source, so the check can find it`, () => {
      expect(readFileSync(join(repositoryFolder, "apps", "web", source), "utf8")).toContain(text);
      const build = writeBuild(
        "with-the-assistant",
        { "_app/immutable/chunks/d.js": `const description="${text} and more";` },
        [],
      );
      expect(designPreviewTraces(build.buildFolder, build.clientManifestPath)).toEqual([
        `_app/immutable/chunks/d.js: has "${text}"`,
      ]);
      // A server has it by itself.
      expect(designPreviewTraces(build.buildFolder, build.clientManifestPath, true)).toEqual([]);
    });
  }

  test("DR-08.6 a published app is read by its files alone, and a folder without an app fails", () => {
    const { buildFolder } = writeBuild(
      "published",
      {
        "index.html": "<html></html>",
        "_app/immutable/chunks/c.js": 'const comment="Readers, authors and editors";',
      },
      [],
    );
    expect(publishedAppTraces(buildFolder, true)).toEqual([
      `${buildFolder}: _app/immutable/chunks/c.js: has "Readers, authors and editors"`,
    ]);
    expect(() => publishedAppTraces(join(buildFolder, "_app"), true)).toThrow("has no built app");
  });

  test("DR-08.6 the site's apps are /app/, and /next/app/ once there is a stable release", () => {
    const siteFolder = join(scratchFolder, "site");
    mkdirSync(join(siteFolder, "app"), { recursive: true });
    expect(siteAppFolders(siteFolder)).toEqual([join(siteFolder, "app")]);
    mkdirSync(join(siteFolder, "next"));
    expect(siteAppFolders(siteFolder)).toEqual([
      join(siteFolder, "app"),
      join(siteFolder, "next", "app"),
    ]);
  });

  test("DR-08.6 the preview is found in the bytes of a binary, and a binary without the app fails", () => {
    const binaryWith = (text: string) =>
      new Uint8Array([0x7f, 0, 0xff, ...new TextEncoder().encode(text), 0, 0xfe]);
    const appFile = "_app/immutable/chunks/a.js";
    expect(designPreviewInBinary(binaryWith(appFile))).toEqual([]);
    expect(
      designPreviewInBinary(
        binaryWith(
          `${appFile} const samples=[{id:"online-shop",name:"Online shop",dialect:"PostgreSQL",comment:"People who can sign in and order"}]`,
        ),
      ),
    ).toEqual(['has "People who can sign in and order"', "has the list of samples"]);
    expect(() => designPreviewInBinary(binaryWith("no app"))).toThrow("no file of the app");
  });

  for (const build of flagBuilds) {
    test(
      `DR-08.6 an app build with ${build.name} ${build.hasPreview ? "has" : "offers no sample and has no code of"} the design preview`,
      () => {
        const traces = buildAppAndFindDesignPreview(build.settings);
        if (build.hasPreview) {
          expect(traces.length).toBeGreaterThan(0);
          // The check knows the list of samples as this build writes it.
          expect(traces.some((trace) => trace.endsWith("has the list of samples"))).toBe(true);
          for (const { text, isInStaticPreview } of serverTexts) {
            expect(traces.some((trace) => trace.includes(text))).toBe(isInStaticPreview);
          }
        } else {
          expect(traces).toEqual([]);
        }
      },
      { timeout: 180_000 },
    );
  }
});
