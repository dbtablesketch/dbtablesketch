// Makes one value of the user docs in docs/wiki/ (NV-12.1): each page's title, description and
// address with its headings and their text, for the command palette. The app's build writes it to a
// file (apps/web/vite.config.ts). It reads the Markdown itself and not the website's search index,
// since a server's app has no website beside it (D33).
//
// Vite, Bun and Playwright's Node all load this module, so it uses nothing of Bun's own.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import GithubSlugger from "github-slugger";
import type { Nodes, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";

import type {
  UserDocs,
  UserDocsPage,
  UserDocsSection,
} from "../apps/web/src/lib/features/docs-search/user-docs";

const markdownExtension = /\.md$/;

/** The characters of a node as the website reads them for a heading's id. */
function plainText(node: Nodes): string {
  if ("children" in node) {
    return node.children.map(plainText).join("");
  }
  return node.type === "text" || node.type === "inlineCode" ? node.value : "";
}

/** One line of what a reader sees: a line break inside a paragraph is a space. */
function lineOf(node: Nodes): string {
  return plainText(node).replace(/\s+/g, " ").trim();
}

/** The lines a reader sees in a block. Component tags, link targets and rules have none. */
function linesOf(block: Nodes): string[] {
  switch (block.type) {
    case "code":
      return [block.value];
    case "paragraph":
    case "heading":
      return [lineOf(block)];
    case "tableRow":
      return [block.children.map(lineOf).join(" ").trim()];
    default:
      return "children" in block ? block.children.flatMap(linesOf) : [];
  }
}

/** The page's text cut at its headings, with the ids Fumadocs gives them (`remarkHeading`). */
function sectionsOf(blocks: RootContent[]): UserDocsSection[] {
  const slugger = new GithubSlugger();
  const sections: { heading: string | null; slug: string | null; lines: string[] }[] = [
    { heading: null, slug: null, lines: [] },
  ];
  for (const block of blocks) {
    if (block.type === "heading") {
      sections.push({ heading: lineOf(block), slug: slugger.slug(plainText(block)), lines: [] });
    } else {
      sections.at(-1)?.lines.push(...linesOf(block));
    }
  }
  return sections
    .map(({ heading, slug, lines }) => ({
      heading,
      slug,
      text: lines.filter((line) => line !== "").join("\n"),
    }))
    .filter(({ heading, text }) => heading !== null || text !== "");
}

/** The front matter's values: one `name: value` on each line, which is all the docs use. */
function readFrontMatter(file: string, frontMatter: string): Map<string, string> {
  return new Map(
    frontMatter.split("\n").map((line) => {
      const [, name, value] = /^(\w+): +(.+?) *$/.exec(line) ?? [];
      if (name === undefined || value === undefined) {
        throw new Error(`${file} has a line in its front matter that is no "name: value": ${line}`);
      }
      return [name, value.replace(/^(["'])(.*)\1$/, "$2")];
    }),
  );
}

function readPage(file: string, address: string): UserDocsPage {
  const [, frontMatter, markdown] =
    /^---\n(.*?)\n---\n(.*)$/s.exec(readFileSync(file, "utf8").replace(/\r\n/g, "\n")) ?? [];
  const values =
    frontMatter === undefined ? new Map<string, string>() : readFrontMatter(file, frontMatter);
  const title = values.get("title");
  const description = values.get("description");
  if (markdown === undefined || title === undefined || description === undefined) {
    throw new Error(`${file} needs a title and a description in its front matter.`);
  }
  const { children } = fromMarkdown(markdown, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
  return { address, title, description, sections: sectionsOf(children) };
}

/** A folder's entries in the order of its `meta.json`; what that does not name comes last. */
function entriesInDocsOrder(folder: string): string[] {
  const metaFile = join(folder, "meta.json");
  const meta = existsSync(metaFile)
    ? (JSON.parse(readFileSync(metaFile, "utf8")) as { pages?: string[] })
    : {};
  const namedEntries = meta.pages ?? [];
  const positionOf = (entry: string): number => {
    const position = namedEntries.indexOf(entry.replace(markdownExtension, ""));
    return position === -1 ? namedEntries.length : position;
  };
  return readdirSync(folder)
    .sort()
    .sort((first, second) => positionOf(first) - positionOf(second));
}

function readFolder(folder: string, folderAddress: string): UserDocsPage[] {
  const folders = new Set(
    readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
  );
  return entriesInDocsOrder(folder).flatMap((entry) => {
    const path = join(folder, entry);
    if (folders.has(entry)) {
      return readFolder(path, `${folderAddress}${entry}/`);
    }
    if (!markdownExtension.test(entry)) {
      return [];
    }
    const pageName = entry.replace(markdownExtension, "");
    // `index` is the page at its folder's own address.
    return [readPage(path, pageName === "index" ? folderAddress : `${folderAddress}${pageName}/`)];
  });
}

/** Every page of the user docs, in the order of the docs' sidebar. */
export function readUserDocs(wikiFolder: string): UserDocs {
  return { pages: readFolder(wikiFolder, "docs/") };
}
