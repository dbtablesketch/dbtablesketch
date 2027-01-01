// The titles of the docs pages in search results (#1586): each says what its page is about.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const wikiFolder = join(import.meta.dir, "..", "..", "..", "docs", "wiki");

/** What fits into a search result before ` | DBTableSketch`. */
const longestSearchTitle = 45;

const searchTitles = readdirSync(wikiFolder, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".md"))
  .map((file) => {
    const [, frontMatter = ""] =
      /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(wikiFolder, file), "utf8")) ?? [];
    const { searchTitle } = Bun.YAML.parse(frontMatter) as { searchTitle?: string };
    return { file, searchTitle };
  });

test("each docs page has one title for search results, which fits and says more than a word or two", () => {
  expect(searchTitles.length).toBeGreaterThan(40);
  for (const { file, searchTitle } of searchTitles) {
    expect(searchTitle, `${file} has no searchTitle`).toBeString();
    expect(searchTitle!.length, `${file}: ${searchTitle}`).toBeLessThanOrEqual(longestSearchTitle);
    expect(searchTitle!.split(" ").length, `${file}: ${searchTitle}`).toBeGreaterThan(2);
  }
});

test("no two docs pages have the same title for search results", () => {
  const titles = searchTitles.map(({ searchTitle }) => searchTitle?.toLowerCase());
  expect(titles.filter((title, index) => titles.indexOf(title) !== index)).toEqual([]);
});
