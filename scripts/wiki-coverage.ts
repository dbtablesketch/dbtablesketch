// The place in the user docs of each feature (WS-03.4): docs/wiki-coverage.json has one entry for
// every feature of docs/plans/acceptance/README.md, with the page of docs/wiki/ and the heading that
// describe it, or why a user needs none. Its test checks the list on every pull request.
//
//     bun scripts/wiki-coverage.ts   # the number of features by kind, what is missing, and problems
//
// An entry is one of these. A page's title stands for the text above its first heading.
//
//     { "feature": "TB-11", "page": "editor/tables.md", "heading": "Move and resize" }
//     { "feature": "CV-03", "noDocs": "The editor does this by itself." }
//     { "feature": "NV-10", "missing": "getting-started.md: how to start the tour" }
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { UserDocsPage } from "../apps/web/src/lib/features/docs-search/user-docs";
import { parseReadmeStatus, type StatusRow } from "./acceptance";
import { readUserDocs } from "./user-docs-file";

export type WikiCoverageEntry = {
  feature: string;
  /** A file below docs/wiki/, with `heading`. */
  page?: string;
  /** The text of a heading on that page, or the page's title. */
  heading?: string;
  /** Why a user needs no docs about it, in one short sentence. */
  noDocs?: string;
  /** What the docs do not say yet, after the page it belongs on. */
  missing?: string;
};

export type WikiCoverageKind = "described" | "noDocs" | "missing";

const repositoryFolder = join(import.meta.dir, "..");

/** The entry's kind, or null when it is none of the three or more than one. */
export function kindOfEntry(entry: WikiCoverageEntry): WikiCoverageKind | null {
  const fields = Object.entries(entry)
    .filter(([name, value]) => name !== "feature" && typeof value === "string" && value !== "")
    .map(([name]) => name)
    .sort();
  if (fields.length !== Object.keys(entry).length - 1) {
    return null;
  }
  switch (fields.join(" ")) {
    case "heading page":
      return "described";
    case "noDocs":
      return "noDocs";
    case "missing":
      return "missing";
    default:
      return null;
  }
}

/** The address that `readUserDocs` gives a file below docs/wiki/. */
export function addressOfPage(page: string): string {
  return `docs/${page.replace(/\.md$/, "/").replace(/(^|\/)index\/$/, "$1")}`;
}

/** Whether a feature needs an entry: everything that is built or being built. */
function needsEntry({ status }: StatusRow): boolean {
  return status !== "Dropped" && status !== "Not started";
}

/**
 * What is wrong with the list, one line for each problem. A feature that nobody started may have an
 * entry, and one that was dropped may not.
 */
export function wikiCoverageProblems(
  features: StatusRow[],
  entries: WikiCoverageEntry[],
  pages: UserDocsPage[],
  { allowsMissing }: { allowsMissing: boolean },
): string[] {
  const problems: string[] = [];
  const featuresById = new Map(features.map((feature) => [feature.id, feature]));
  const pagesByAddress = new Map(pages.map((page) => [page.address, page]));
  const listedFeatures = new Set<string>();
  for (const entry of entries) {
    const { feature: featureId, page: file = "", heading } = entry;
    if (listedFeatures.has(featureId)) {
      problems.push(`${featureId} is in the list more than once`);
    }
    listedFeatures.add(featureId);
    const feature = featuresById.get(featureId);
    if (feature === undefined) {
      problems.push(`${featureId} is no feature of docs/plans/acceptance/README.md`);
    } else if (feature.status === "Dropped") {
      problems.push(`${featureId} was dropped, so it has no place in the docs`);
    }
    const kind = kindOfEntry(entry);
    if (kind === null) {
      problems.push(`${featureId} needs a page with a heading, or noDocs, or missing, and no more`);
    } else if (kind === "missing" && !allowsMissing) {
      problems.push(`${featureId} is missing in the docs: ${entry.missing}`);
    } else if (kind === "described") {
      const page = file.endsWith(".md") ? pagesByAddress.get(addressOfPage(file)) : undefined;
      if (page === undefined) {
        problems.push(`${featureId} names docs/wiki/${file}, which does not exist`);
      } else if (
        heading !== page.title &&
        !page.sections.some((section) => section.heading === heading)
      ) {
        problems.push(`${featureId} names the heading "${heading}", which ${file} does not have`);
      }
    }
  }
  for (const feature of features) {
    if (needsEntry(feature) && !listedFeatures.has(feature.id)) {
      problems.push(`${feature.id} ${feature.name} is not in docs/wiki-coverage.json`);
    }
  }
  return problems;
}

/** The list, the features and the pages of this checkout. */
export function readWikiCoverage(): {
  features: StatusRow[];
  entries: WikiCoverageEntry[];
  pages: UserDocsPage[];
} {
  const docsFolder = join(repositoryFolder, "docs");
  return {
    features: parseReadmeStatus(
      readFileSync(join(docsFolder, "plans", "acceptance", "README.md"), "utf8"),
    ).rows,
    entries: JSON.parse(
      readFileSync(join(docsFolder, "wiki-coverage.json"), "utf8"),
    ) as WikiCoverageEntry[],
    pages: readUserDocs(join(docsFolder, "wiki")).pages,
  };
}

if (import.meta.main) {
  const { features, entries, pages } = readWikiCoverage();
  const entriesOfKind = (kind: WikiCoverageKind) =>
    entries.filter((entry) => kindOfEntry(entry) === kind);
  const missingEntries = entriesOfKind("missing");
  console.log(
    `${entries.length} features: ${entriesOfKind("described").length} described, ` +
      `${entriesOfKind("noDocs").length} need no docs, ${missingEntries.length} missing`,
  );
  for (const { feature, missing } of missingEntries) {
    console.log(`  ${feature} ${missing}`);
  }
  const problems = wikiCoverageProblems(features, entries, pages, { allowsMissing: true });
  for (const problem of problems) {
    console.error(problem);
  }
  process.exit(problems.length === 0 ? 0 : 1);
}
