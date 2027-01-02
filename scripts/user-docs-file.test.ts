import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";

import { docsPageOrder, pagesMissingFromSidebar } from "../website/lib/docs/docs-page-order";
import { readUserDocs } from "./user-docs-file";

const wikiFolder = join(import.meta.dir, "..", "docs", "wiki");
const fixtureFolders: string[] = [];

/** A folder of docs with these files, removed after the tests. */
function wikiWith(files: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), "user-docs-"));
  fixtureFolders.push(folder);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
  return folder;
}

const pageText = (title: string, markdown = "") =>
  `---\ntitle: ${title}\ndescription: About ${title}.\n---\n\n${markdown}\n`;

function sectionsOfPage(markdown: string) {
  return readUserDocs(wikiWith({ "index.md": pageText("Page", markdown) })).pages[0]?.sections;
}

afterAll(() => {
  for (const folder of fixtureFolders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("the user docs of this checkout", () => {
  const { pages } = readUserDocs(wikiFolder);

  test("NV-12.1 has every page that the meta.json files name, in their order, and no other", () => {
    expect(pagesMissingFromSidebar(wikiFolder)).toEqual([]);
    expect(pages.map((page) => `/${page.address}`)).toEqual(docsPageOrder(wikiFolder));
  });

  test("DR-08.6 no page names the design preview or its sample diagrams", () => {
    for (const page of pages) {
      expect(JSON.stringify(page), page.address).not.toMatch(
        /design[ -]preview|\/d\/(online-shop|blog)\b/i,
      );
    }
  });

  test("NV-12.1 every page has a title, a description, headings and text", () => {
    for (const { address, title, description, sections } of pages) {
      expect(title, address).not.toBe("");
      expect(description, address).not.toBe("");
      expect(
        sections.some((section) => section.heading !== null),
        address,
      ).toBe(true);
      expect(
        sections.some((section) => section.text !== ""),
        address,
      ).toBe(true);
    }
  });

  test("the file stays small: 251,042 bytes and 77,357 with gzip on 2027-01-01, plus 25%", () => {
    const fileText = JSON.stringify({ pages });
    expect(Buffer.byteLength(fileText)).toBeLessThan(313_803);
    expect(gzipSync(fileText, { level: 9 }).byteLength).toBeLessThan(96_696);
  });
});

describe("reading a folder of docs", () => {
  test("NV-12.1 a page that no meta.json names is in the file and is named by the check", () => {
    const folder = wikiWith({
      "meta.json": JSON.stringify({ pages: ["---Start---", "index", "editor", "[Log](/log)"] }),
      "index.md": pageText("Start"),
      "editor/meta.json": JSON.stringify({ pages: ["tables", "canvas"] }),
      "editor/canvas.md": pageText("Canvas"),
      "editor/forgotten.md": pageText("Forgotten"),
      "editor/tables.md": pageText("Tables"),
    });
    expect(readUserDocs(folder).pages.map((page) => page.address)).toEqual([
      "docs/",
      "docs/editor/tables/",
      "docs/editor/canvas/",
      "docs/editor/forgotten/",
    ]);
    expect(pagesMissingFromSidebar(folder)).toEqual(["/docs/editor/forgotten/"]);
  });

  test("text before the first heading has none, and equal headings get ids of their own", () => {
    expect(sectionsOfPage("Before.\n\n## Add `a` table\n\nOne.\n\n### Again\n\n## Again")).toEqual([
      { heading: null, slug: null, text: "Before." },
      { heading: "Add a table", slug: "add-a-table", text: "One." },
      { heading: "Again", slug: "again", text: "" },
      { heading: "Again", slug: "again-1", text: "" },
    ]);
  });

  test("the text is what a reader sees, with the code and without marks and addresses", () => {
    const markdown = [
      "Open **the\nmenu** and [read more](./other.md#part).",
      "<InstallWithAi />",
      "- one\n- two\n  - three",
      "| Key | Does |\n| --- | --- |\n| `T` | A table |",
      "```sh\ndocker run \\\n  dbtablesketch\n```",
    ].join("\n\n");
    expect(sectionsOfPage(markdown)?.[0]?.text.split("\n")).toEqual([
      "Open the menu and read more.",
      "one",
      "two",
      "three",
      "Key Does",
      "T A table",
      "docker run \\",
      "  dbtablesketch",
    ]);
  });

  test("a page without a title or a description stops the build with the page's name", () => {
    const folder = wikiWith({ "lost.md": "---\ntitle: Lost\n---\n\nText.\n" });
    expect(() => readUserDocs(folder)).toThrow("lost.md needs a title and a description");
    expect(() => readUserDocs(wikiWith({ "bare.md": "Text.\n" }))).toThrow("bare.md needs a title");
  });
});
