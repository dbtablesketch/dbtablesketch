import { describe, expect, test } from "bun:test";

import type { UserDocsPage } from "../apps/web/src/lib/features/docs-search/user-docs";
import type { StatusRow } from "./acceptance";
import {
  addressOfPage,
  kindOfEntry,
  readWikiCoverage,
  type WikiCoverageEntry,
  wikiCoverageProblems,
} from "./wiki-coverage";

function featureWith(id: string, status: string): StatusRow {
  return { id, name: `Feature ${id}`, phase: "Phase 1", criteria: 1, status };
}

const tablesPage: UserDocsPage = {
  address: "docs/editor/tables/",
  title: "Tables",
  description: "About tables.",
  sections: [
    { heading: null, slug: null, text: "A table has columns." },
    { heading: "Resize a table", slug: "resize-a-table", text: "Drag a corner." },
  ],
};

function problemsOf(
  entries: WikiCoverageEntry[],
  features: StatusRow[] = [featureWith("TB-11", "Accepted 2026-12-24")],
  allowsMissing = true,
): string[] {
  return wikiCoverageProblems(features, entries, [tablesPage], { allowsMissing });
}

const describedEntry = {
  feature: "TB-11",
  page: "editor/tables.md",
  heading: "Resize a table",
};

describe("the list of this checkout", () => {
  // `missing` is allowed until the docs of the first stable release are written.
  test("WS-03.4 has a page with a heading, or a reason for none, for every feature", () => {
    const { features, entries, pages } = readWikiCoverage();
    expect(features.length).toBeGreaterThan(300);
    expect(wikiCoverageProblems(features, entries, pages, { allowsMissing: true })).toEqual([]);
  });
});

describe("wikiCoverageProblems", () => {
  test("WS-03.4 accepts a heading, a page's title, a reason and what is missing", () => {
    expect(problemsOf([describedEntry])).toEqual([]);
    expect(problemsOf([{ ...describedEntry, heading: "Tables" }])).toEqual([]);
    expect(problemsOf([{ feature: "TB-11", noDocs: "It needs none." }])).toEqual([]);
    expect(problemsOf([{ feature: "TB-11", missing: "editor/tables.md: how" }])).toEqual([]);
  });

  test("WS-03.4 finds a built feature that is not in the list", () => {
    for (const status of ["Accepted 2026-12-24", "In progress"]) {
      expect(problemsOf([], [featureWith("TB-11", status)])).toEqual([
        "TB-11 Feature TB-11 is not in docs/wiki-coverage.json",
      ]);
    }
    expect(
      problemsOf([], [featureWith("TB-11", "Not started"), featureWith("TB-08", "Dropped")]),
    ).toEqual([]);
  });

  test("WS-03.4 takes an entry for a feature that is not started, and none for a dropped one", () => {
    expect(problemsOf([describedEntry], [featureWith("TB-11", "Not started")])).toEqual([]);
    expect(problemsOf([describedEntry], [featureWith("TB-11", "Dropped")])).toEqual([
      "TB-11 was dropped, so it has no place in the docs",
    ]);
  });

  test("WS-03.4 finds a feature that is there twice, and one that does not exist", () => {
    expect(problemsOf([describedEntry, describedEntry])).toEqual([
      "TB-11 is in the list more than once",
    ]);
    expect(problemsOf([describedEntry, { ...describedEntry, feature: "TB-99" }])).toEqual([
      "TB-99 is no feature of docs/plans/acceptance/README.md",
    ]);
  });

  test("WS-03.4 finds a page and a heading that do not exist", () => {
    for (const page of ["editor/rows.md", "editor/tables"]) {
      expect(problemsOf([{ ...describedEntry, page }])).toEqual([
        `TB-11 names docs/wiki/${page}, which does not exist`,
      ]);
    }
    expect(problemsOf([{ ...describedEntry, heading: "Resize tables" }])).toEqual([
      'TB-11 names the heading "Resize tables", which editor/tables.md does not have',
    ]);
  });

  test("WS-03.4 finds an entry of no kind and one of two", () => {
    for (const entry of [
      { feature: "TB-11" },
      { feature: "TB-11", noDocs: "" },
      { feature: "TB-11", page: "editor/tables.md" },
      { ...describedEntry, noDocs: "It needs none." },
      { ...describedEntry, note: "Something else" },
    ]) {
      expect(problemsOf([entry])).toEqual([
        "TB-11 needs a page with a heading, or noDocs, or missing, and no more",
      ]);
    }
  });

  test("WS-03.4 finds what is missing once that is no longer allowed", () => {
    const entry = { feature: "TB-11", missing: "editor/tables.md: how" };
    expect(problemsOf([entry], undefined, false)).toEqual([
      "TB-11 is missing in the docs: editor/tables.md: how",
    ]);
    expect(problemsOf([describedEntry], undefined, false)).toEqual([]);
  });
});

test("addressOfPage gives the address that the user docs have", () => {
  expect(addressOfPage("editor/tables.md")).toBe("docs/editor/tables/");
  expect(addressOfPage("index.md")).toBe("docs/");
  expect(addressOfPage("editor/index.md")).toBe("docs/editor/");
});

test("kindOfEntry names the three kinds", () => {
  expect(kindOfEntry(describedEntry)).toBe("described");
  expect(kindOfEntry({ feature: "TB-11", noDocs: "It needs none." })).toBe("noDocs");
  expect(kindOfEntry({ feature: "TB-11", missing: "editor/tables.md: how" })).toBe("missing");
});
