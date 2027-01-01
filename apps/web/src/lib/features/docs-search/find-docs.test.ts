import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { findDocs } from "./find-docs.ts";
import type { UserDocs, UserDocsPage } from "./user-docs.ts";

const realDocs = JSON.parse(
  readFileSync(new URL("./user-docs.generated.json", import.meta.url), "utf8"),
) as UserDocs;

/** What a person types, and the page that answers it. */
const questions: [typed: string, page: string][] = [
  ["export sql", "docs/editor/export/"],
  ["how do I undo?", "docs/editor/selecting-and-editing/"],
  ["share a link", "docs/sharing/snapshot-links/"],
  ["backup", "docs/self-hosting/backup-and-upgrade/"],
  ["postgres", "docs/self-hosting/database/"],
  ["dark mode", "docs/getting-started/"],
  ["foreign key", "docs/editor/relationships/"],
  ["reset password", "docs/self-hosting/accounts-and-settings/"],
  ["shortcuts", "docs/editor/keyboard-shortcuts/"],
  ["print", "docs/editor/docs-view/"],
];

function pageWith(
  name: string,
  sections: [heading: string | null, text: string][] = [],
): UserDocsPage {
  return {
    address: `docs/${name.toLowerCase()}/`,
    title: name,
    description: `About ${name}.`,
    sections: sections.map(([heading, text]) => ({
      heading,
      slug: heading === null ? null : heading.toLowerCase().replaceAll(" ", "-"),
      text,
    })),
  };
}

const addressesOf = (pages: UserDocsPage[], typed: string) =>
  findDocs({ pages }, typed).map((found) => found.address);

describe("the user docs of this checkout", () => {
  test.each(questions)("NV-12.2 %j finds the page %s first", (typed, page) => {
    const found = findDocs(realDocs, typed);
    const foundAddresses = found.map((result) => result.address).join(", ");
    expect(found[0]?.address.split("#")[0], `${typed} found: ${foundAddresses}`).toBe(page);
  });

  test("NV-12.2 at least four of the ten questions are in no title", () => {
    const inNoTitle = questions.filter(([typed]) =>
      findDocs(realDocs, typed).every((found) => found.matched !== "title"),
    );
    expect(questions).toHaveLength(10);
    expect(inNoTitle.length).toBeGreaterThanOrEqual(4);
  });

  test("NV-12.2 every result has a short piece of text and an address of its own", () => {
    for (const [typed] of questions) {
      const found = findDocs(realDocs, typed);
      expect(found.length, typed).toBeLessThanOrEqual(5);
      expect(new Set(found.map((result) => result.address)).size, typed).toBe(found.length);
      for (const { excerpt } of found) {
        expect(excerpt, typed).toMatch(/^\S[^\n]*$/);
        expect(excerpt.length, typed).toBeLessThanOrEqual(122);
      }
    }
  });
});

describe("the order of the results", () => {
  test("NV-12.2 titles come first, then headings, then text, whatever the order of the docs", () => {
    const pages = [
      pageWith("Canvas", [["Move", "Drag a table to its place."]]),
      pageWith("Editor", [["Add a table", "Press T."]]),
      pageWith("Table"),
    ];
    expect(findDocs({ pages }, "TABLE")).toEqual([
      {
        address: "docs/table/",
        title: "Table",
        heading: null,
        excerpt: "About Table.",
        matched: "title",
      },
      {
        address: "docs/editor/#add-a-table",
        title: "Editor",
        heading: "Add a table",
        excerpt: "Press T.",
        matched: "heading",
      },
      {
        address: "docs/canvas/#move",
        title: "Canvas",
        heading: "Move",
        excerpt: "Drag a table to its place.",
        matched: "text",
      },
    ]);
  });

  test("the whole phrase comes before its words apart, and those before words in two sections", () => {
    const pages = [
      pageWith("Apart", [
        ["One", "The red fox."],
        ["Two", "A line."],
      ]),
      pageWith("Words", [["One", "A line that is red."]]),
      pageWith("Phrase", [["One", "Draws a red line."]]),
    ];
    expect(addressesOf(pages, "red line")).toEqual([
      "docs/phrase/#one",
      "docs/words/#one",
      "docs/apart/",
    ]);
  });

  test("a page without one of the words is not found", () => {
    expect(addressesOf([pageWith("Page", [["One", "A red fox."]])], "red line")).toEqual([]);
  });

  test("a word inside another one comes after a word of its own", () => {
    const pages = [pageWith("Blueprint"), pageWith("Paper", [["Send", "Then print it."]])];
    expect(addressesOf(pages, "print")).toEqual(["docs/paper/#send", "docs/blueprint/"]);
  });

  test("a place that is found by its name and by its text is there once", () => {
    const pages = [pageWith("Blueprint", [["Reprint", "A reprint."]])];
    expect(addressesOf(pages, "print")).toEqual(["docs/blueprint/", "docs/blueprint/#reprint"]);
  });

  test("equal results keep the order of the docs", () => {
    const pages = ["Second", "First", "Third"].map((name) => pageWith(name, [["Zoom", "In."]]));
    expect(addressesOf(pages, "zoom")).toEqual([
      "docs/second/#zoom",
      "docs/first/#zoom",
      "docs/third/#zoom",
    ]);
  });

  test("one page has two places at most, and there are five in all", () => {
    const headings: [string, string][] = [
      ["Zoom in", ""],
      ["Zoom out", ""],
      ["Zoom to fit", ""],
    ];
    const pages = ["A", "B", "C"].map((name) => pageWith(name, headings));
    expect(addressesOf(pages, "zoom")).toEqual([
      "docs/a/#zoom-in",
      "docs/a/#zoom-out",
      "docs/b/#zoom-in",
      "docs/b/#zoom-out",
      "docs/c/#zoom-in",
    ]);
  });
});

describe("what is typed", () => {
  const pages = [
    pageWith("Page", [
      ["Marks", "Café (100,5) and C:\\data and .env and a+b*"],
      ["Theme", "A dark theme. People sign in."],
    ]),
  ];

  test("NV-12.2 two characters find nothing and three do, with spaces around them or not", () => {
    expect(addressesOf(pages, "")).toEqual([]);
    expect(addressesOf(pages, "da")).toEqual([]);
    expect(addressesOf(pages, "  da  ")).toEqual([]);
    expect(addressesOf(pages, "dar")).toEqual(["docs/page/#theme"]);
    expect(addressesOf(pages, "  DARK   theme ")).toEqual(["docs/page/#theme"]);
  });

  test.each(["CAFÉ", "(100", "c:\\", ".env", "a+b*"])("%j is text and no pattern", (typed) => {
    expect(addressesOf(pages, typed)).toEqual(["docs/page/#marks"]);
  });

  test.each([".*", "...", "[a-z]", "\\w+", "???", "nothing like it"])(
    "%j is not there and finds nothing",
    (typed) => {
      expect(addressesOf(pages, typed)).toEqual([]);
    },
  );

  test.each(["dark mode", "login", "log in", "how do I log in?"])(
    "%j finds what the docs call by another name",
    (typed) => {
      expect(addressesOf(pages, typed)).toEqual(["docs/page/#theme"]);
    },
  );
});

describe("the piece of text", () => {
  const excerptFor = (text: string, typed: string) =>
    findDocs({ pages: [pageWith("Page", [["Part", text]])] }, typed)[0]?.excerpt;

  test("is the line that was found, and stays text when it looks like HTML", () => {
    expect(excerptFor('First.\n<b onclick="run()">needle</b>\nLast.', "needle")).toBe(
      '<b onclick="run()">needle</b>',
    );
  });

  test("is cut at words around the first place found", () => {
    const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");
    expect(excerptFor(`${words(50)} needle ${words(50)}`, "needle")).toMatch(
      /^…(word )+needle( word)+…$/,
    );
    expect(excerptFor(`needle ${words(50)}`, "needle")).toMatch(/^needle( word)+…$/);
    expect(excerptFor(`${words(50)} needle`, "needle")).toMatch(/^…(word )+needle$/);
  });
});
