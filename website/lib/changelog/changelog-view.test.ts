import { describe, expect, test } from "bun:test";

import {
  countByHeading,
  filterReleases,
  isServerEntry,
  mergeGroups,
  splitLead,
} from "./changelog-view";
import type { ChangelogRelease } from "./parse-changelog";

const entry = (text: string) => ({ text, pullRequestNumber: null });

const releases: ChangelogRelease[] = [
  {
    version: "Unreleased",
    releaseDate: "",
    groups: [
      { heading: "Added", entries: [entry("Import reads DBML."), entry("On a server, teams.")] },
      { heading: "Fixed", entries: [entry("Undo works after an import.")] },
    ],
  },
  {
    version: "0.1.0",
    releaseDate: "2026-11-01",
    groups: [{ heading: "Added", entries: [entry("Export writes SQL.")] }],
  },
];

describe("changelog view", () => {
  test("WS-06.1 groups with the same heading are put together, with no entry lost", () => {
    const merged = mergeGroups([
      { heading: "Added", entries: [entry("one")] },
      { heading: "Fixed", entries: [entry("two")] },
      { heading: "Added", entries: [entry("three")] },
    ]);
    expect(merged.map((group) => group.heading)).toEqual(["Added", "Fixed"]);
    expect(merged[0]?.entries.map(({ text }) => text)).toEqual(["one", "three"]);
  });

  test("an entry's lead ends at the first colon or sentence, never inside code or a link", () => {
    expect(splitLead("Tools has prompts for chats: copy one. Paste it.")).toEqual({
      lead: "Tools has prompts for chats:",
      rest: " copy one. Paste it.",
    });
    expect(splitLead("Import reads `a: b. C` in a [file: x](https://x.test/). Then more.")).toEqual(
      {
        lead: "Import reads `a: b. C` in a [file: x](https://x.test/).",
        rest: " Then more.",
      },
    );
    expect(splitLead("Import: it reads a whole folder. Then more.").lead).toBe(
      "Import: it reads a whole folder.",
    );
    expect(splitLead("One short line.")).toEqual({ lead: "One short line.", rest: "" });
  });

  test("a search finds the entries with every word, and a heading narrows them", () => {
    const textsOf = (search: string, heading: string | null) =>
      filterReleases(releases, { search, heading }).flatMap((release) =>
        release.groups.flatMap((group) => group.entries.map(({ text }) => text)),
      );
    expect(textsOf("", null)).toHaveLength(4);
    expect(textsOf("IMPORT", null)).toEqual(["Import reads DBML.", "Undo works after an import."]);
    expect(textsOf("import undo", null)).toEqual(["Undo works after an import."]);
    expect(textsOf("import", "Added")).toEqual(["Import reads DBML."]);
    expect(filterReleases(releases, { search: "nothing like it", heading: null })).toEqual([]);
  });

  test("the entries are counted by heading over all releases", () => {
    expect(countByHeading(releases)).toEqual([
      { heading: "Added", count: 3 },
      { heading: "Fixed", count: 1 },
    ]);
  });

  test("entries about a server are told apart", () => {
    expect(isServerEntry(entry("On a server with email, people hear of it."))).toBe(true);
    expect(isServerEntry(entry("Export works on a server too."))).toBe(false);
  });
});
