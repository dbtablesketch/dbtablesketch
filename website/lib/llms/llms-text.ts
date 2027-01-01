// The docs for AI agents (WS-05.1, 07-site.md): `/llms.txt` says what DBTableSketch is and
// links every docs page with its description, so an agent given only the site address finds its
// way; `/llms-full.txt` holds the full text of every page. Both are built at export time from the
// same pages and order as the docs sidebar. Every address in them is whole (`https://...`), since a
// tool may have the text alone and not know where it came from.

import {
  exampleDiagramOf,
  examplePages,
  examplePath,
  examplesOverview,
} from "../examples/example-pages";
import {
  exportFormatGroups,
  importFormats,
  namesInSentence,
  supportedDatabases,
} from "../landing/product-facts";
import type { ReferencePage } from "../reference/reference-pages";
import { searchPages } from "../search-pages/search-pages";
import { withWholeAddresses } from "./whole-addresses";

export type LlmsDocsPage = {
  title: string;
  description: string;
  /** The page's whole address: `https://dbtablesketch.com/docs/getting-started/`. */
  url: string;
  /** The page's file in docs/wiki/, which its links start from: `editor/import.md`. */
  file: string;
  /** The page's Markdown as written in docs/wiki/, front matter included or not. */
  markdown: string;
};

export type LlmsSite = {
  /** Where the site is, without a slash at its end: `https://dbtablesketch.com`. */
  siteAddress: string;
  pages: LlmsDocsPage[];
  /** The Install with AI prompt (WS-05.2) for the shown release, null without one. */
  installWithAiPrompt: string | null;
  /** The release `/download/` shows (WS-07.2), null without one. */
  shownRelease: LlmsRelease | null;
  /** The reference pages the site has (WS-08.3). */
  referencePages: readonly ReferencePage[];
};

/** The shown release, as the notice names it. */
export type LlmsRelease = {
  version: string;
  channel: "beta" | "stable";
};

/** What DBTableSketch is, in the words of the README: no promise of unbuilt features. */
export const projectSummary =
  "A self-hostable, open source database diagram (ER diagram) tool: design a schema by drawing tables on a canvas or by writing DBML, and keep both in sync.";

/**
 * Where the project stands: without a shown release there is no release yet; with one, it names
 * the newest release and the Download page (WS-07.9), so the notice never says what is no longer true.
 */
export function developmentNotice(site: Pick<LlmsSite, "siteAddress" | "shownRelease">): string {
  if (site.shownRelease === null) {
    return "DBTableSketch is under development. There is no release yet; the app on this site is a design preview that runs in the browser. These docs describe only what works today and mark anything planned.";
  }
  return `The newest release is DBTableSketch ${site.shownRelease.version} (${site.shownRelease.channel}): run it with Docker or download it from ${site.siteAddress}/download/. The app on this site runs in the browser. These docs describe only what works today.`;
}

/**
 * What somebody asks before they look further, in plain facts (#1586). The lists are the landing
 * page's own (product-facts.ts), and what only a server has is named once people can run one.
 */
export function plainFacts(site: Pick<LlmsSite, "shownRelease">): string[] {
  const hasServer = site.shownRelease !== null;
  const exportedFormats = exportFormatGroups.flatMap((group) => group.formats);
  return [
    "- What it is: an editor for ER diagrams (ERD) of database schemas. The diagram and its DBML text are two views of one schema, and both can be edited.",
    `- Where it runs: in the browser, on this site, without an account; diagrams stay on the person's computer.${
      hasServer
        ? " Or on a server of one's own, with accounts, teams and live editing; diagrams are in its database."
        : ""
    }`,
    "- For whom: people who design, document or explain a database schema, alone or in a team.",
    "- What it costs: nothing. Every feature is free for everyone, without plans, paid tiers or a limit on the number of diagrams. The license is Apache-2.0.",
    `- Databases: ${namesInSentence(supportedDatabases, "and")}. Each diagram is for one of them and can be switched to another.`,
    `- Reads: ${namesInSentence(importFormats, "and")}.`,
    `- Writes: ${namesInSentence(exportedFormats, "and")}.`,
    "- What it does not do: it does not connect to a running database, so a schema comes in as text or a file. Exported SQL creates a new schema; it has no `ALTER TABLE` for what changed in one that exists. From a SQL dump it takes the structure, not the rows.",
  ];
}

/** Removes a leading `---` front matter block. */
export function withoutFrontMatter(markdown: string): string {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "");
}

/**
 * The Markdown with each `<InstallWithAi />` line replaced by the prompt under its heading, as the
 * docs page shows it, or removed without a shown release (D3 of the download-page plan).
 */
export function withComponentTexts(markdown: string, installWithAiPrompt: string | null): string {
  if (installWithAiPrompt === null) {
    // The tag's line and the blank lines before it.
    return markdown.replace(/\n*^[ \t]*<InstallWithAi\s*\/>[ \t]*$/gm, "");
  }
  const installWithAiText = [
    "## Install with AI",
    "",
    "```text",
    installWithAiPrompt.trimEnd(),
    "```",
  ].join("\n");
  return markdown.replace(/^[ \t]*<InstallWithAi\s*\/>[ \t]*$/gm, () => installWithAiText);
}

/** `/llms.txt` in the llmstxt.org format: title, summary, notes, then link lists. */
export function buildLlmsText(site: LlmsSite): string {
  const docsLinks = site.pages.map((page) => `- [${page.title}](${page.url}): ${page.description}`);
  return [
    "# DBTableSketch",
    "",
    `> ${projectSummary}`,
    "",
    developmentNotice(site),
    "",
    ...plainFacts(site),
    "",
    `- App (runs in the browser): ${site.siteAddress}/app/`,
    "- Star on GitHub (Apache-2.0): https://github.com/dbtablesketch/dbtablesketch",
    "",
    "## Docs",
    "",
    ...docsLinks,
    "",
    "## Examples with their steps",
    "",
    ...searchPages.map(
      ({ name, path, description }) => `- [${name}](${site.siteAddress}${path}): ${description}`,
    ),
    "",
    "## Finished designs, each with its SQL",
    "",
    `- [${examplesOverview.name}](${site.siteAddress}${examplesOverview.path}): ${examplesOverview.description}`,
    ...examplePages.map(
      ({ id, description }) =>
        `- [${exampleDiagramOf(id).name}](${site.siteAddress}${examplePath(id)}): ${description}`,
    ),
    "",
    "## For agents",
    "",
    `- [Links that open a diagram](${site.siteAddress}/agents.md): how to write one from SQL, DBML, a file on GitHub or a patch`,
    `- [Patch format](${site.siteAddress}/schema-patch-contract.json): every operation and field of a patch, as a JSON Schema`,
    ...site.referencePages.map(
      ({ name, path, description }) => `- [${name}](${site.siteAddress}${path}): ${description}`,
    ),
    "",
    "## Optional",
    "",
    `- [Full docs text](${site.siteAddress}/llms-full.txt): every docs page above in one file`,
    `- [Changelog](${site.siteAddress}/changelog/): what changed in each release`,
    "",
  ].join("\n");
}

/** `/llms-full.txt`: every docs page in sidebar order, each under its title and address. */
export function buildLlmsFullText(site: LlmsSite): string {
  const pageSections = site.pages.map((page) =>
    [
      `# ${page.title}`,
      "",
      `Source: ${page.url}`,
      "",
      `> ${page.description}`,
      "",
      withComponentTexts(
        withWholeAddresses(withoutFrontMatter(page.markdown), page.file, site.siteAddress),
        site.installWithAiPrompt,
      ).trim(),
      "",
    ].join("\n"),
  );
  return [
    "# DBTableSketch docs",
    "",
    `> ${projectSummary}`,
    "",
    developmentNotice(site),
    "",
    ...pageSections,
  ].join("\n");
}
