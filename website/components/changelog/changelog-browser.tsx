"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { countByHeading, filterReleases } from "@/lib/changelog/changelog-view";
import type { ShownChangelogRelease } from "@/lib/changelog/load-changelog";
import type { ChangelogRelease } from "@/lib/changelog/parse-changelog";
import { releaseGraphRows } from "@/lib/changelog/release-graph-rows";
import { repositoryUrl } from "@/lib/community-links";
import { cn } from "@/lib/utils";

import { useOlderReleases } from "./use-older-releases";
import { GraphContinues, graphClassName, GraphLegend } from "./release-graph";
import { ReleaseSection } from "./release-section";

function entryCount(releases: readonly ChangelogRelease[]): number {
  return countByHeading(releases).reduce((total, { count }) => total + count, 0);
}

/** How many releases a search shows at first, and how many more each click adds. */
const resultStep = 5;

const moreButtonClassName =
  "rounded-xl bg-blueprint/10 px-5 py-2.5 text-sm font-medium transition-colors hover:bg-blueprint/20 disabled:opacity-60 max-sm:min-h-11";

type ChangelogBrowserProps = {
  /** The releases that are part of the page. */
  newestReleases: ShownChangelogRelease[];
  /** How many files the older releases are in; the browser loads them on demand. */
  olderPageCount: number;
  /** The changes of every release, the older ones too. */
  counts: { heading: string; count: number }[];
  /** Whether any release is a stable one. */
  hasStable: boolean;
};

/**
 * The changelog with a search and a choice of kind, both of which stay in view. Older releases come
 * a few at a time, so the page stays short; a search loads all of them, since it looks everywhere.
 */
export function ChangelogBrowser({
  newestReleases,
  olderPageCount,
  counts,
  hasStable,
}: ChangelogBrowserProps) {
  const [search, setSearch] = useState("");
  const [chosenHeading, setChosenHeading] = useState<string | null>(null);
  /** How many files of older releases show without a search. */
  const [shownPageCount, setShownPageCount] = useState(0);
  const [shownResultCount, setShownResultCount] = useState(resultStep);
  const older = useOlderReleases();
  const isSearching = search.trim() !== "";

  const foundReleases = useMemo(
    () =>
      filterReleases(
        [
          ...newestReleases,
          ...(isSearching ? older.pages : older.pages.slice(0, shownPageCount)).flat(),
        ],
        { search, heading: chosenHeading },
      ),
    [newestReleases, older.pages, shownPageCount, isSearching, search, chosenHeading],
  );
  const shownReleases = isSearching ? foundReleases.slice(0, shownResultCount) : foundReleases;
  const hasOlder = !isSearching && shownPageCount < olderPageCount;
  const graphRows = releaseGraphRows(shownReleases, hasOlder);
  const lastRow = graphRows.at(-1);

  const changeSearch = (nextSearch: string) => {
    setSearch(nextSearch);
    setShownResultCount(resultStep);
    if (nextSearch.trim() !== "") {
      void older.loadPages(olderPageCount);
    }
  };

  const showOlder = () => {
    setShownPageCount(shownPageCount + 1);
    void older.loadPages(shownPageCount + 1);
  };
  const foundCount = entryCount(foundReleases);
  const kinds = [
    { heading: null, label: "All", count: counts.reduce((total, { count }) => total + count, 0) },
    ...counts.map(({ heading, count }) => ({ heading, label: heading, count })),
  ];

  return (
    <div className="grid gap-8">
      <div
        role="search"
        className="changelog-tools z-10 md:sticky md:top-14 -mx-4 flex flex-col gap-3 border-b bg-fd-background/90 px-4 py-3 backdrop-blur-md md:flex-row md:items-center"
      >
        <label className="relative flex-1">
          <span className="sr-only">Search the changelog</span>
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fd-muted-foreground"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => changeSearch(event.target.value)}
            placeholder="Search changes, such as import"
            className="h-11 w-full rounded-xl border bg-fd-card pr-11 pl-10 text-base outline-none placeholder:text-fd-muted-foreground focus-visible:border-blueprint focus-visible:ring-2 focus-visible:ring-blueprint/25 sm:h-10 sm:text-sm"
          />
          {search !== "" && (
            <button
              type="button"
              aria-label="Clear the search"
              onClick={() => changeSearch("")}
              className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-fd-muted-foreground transition-colors hover:text-fd-foreground"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </button>
          )}
        </label>
        <div role="group" aria-label="Kind of change" className="flex flex-wrap gap-1 sm:gap-1.5">
          {kinds.map(({ heading, label, count }) => {
            const isChosen = heading === chosenHeading;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={isChosen}
                onClick={() => setChosenHeading(heading)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors max-sm:min-h-11",
                  isChosen
                    ? "bg-blueprint-soft text-fd-foreground"
                    : "text-fd-muted-foreground hover:bg-blueprint-soft/40 hover:text-fd-foreground",
                )}
              >
                {label}
                <span className="text-xs font-normal tabular-nums max-sm:hidden">{count}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p
        role="status"
        className={cn("text-sm text-fd-muted-foreground", !isSearching && "sr-only")}
      >
        {foundCount === 1 ? "1 change" : `${foundCount} changes`}
        {isSearching && ` found for "${search}"`}
        {isSearching && older.isLoading && ", still looking through older releases"}
      </p>
      {/* A new search starts every list at its first entries again. */}
      <div className={cn(graphClassName, shownReleases.length === 0 && !hasOlder && "hidden")}>
        <GraphLegend hasStable={hasStable} />
        {shownReleases.map((release, index) => (
          <ReleaseSection
            key={`${release.version}-${chosenHeading}-${search}`}
            release={release}
            isNewest={release.version === newestReleases[0]?.version}
            graphRow={graphRows[index]!}
            isFirst={index === 0}
            isLast={index === shownReleases.length - 1 && !hasOlder}
          />
        ))}
        {hasOlder && !older.hasFailed && (
          <div className="changelog-more relative flex items-center py-2 pl-(--inset)">
            <GraphContinues
              lane={lastRow?.lane ?? "beta"}
              isMainToCome={lastRow?.isMainToCome ?? true}
            />
            <button
              type="button"
              disabled={older.isLoading}
              onClick={showOlder}
              className={moreButtonClassName}
            >
              {older.isLoading ? "Loading..." : "Show older releases"}
            </button>
          </div>
        )}
      </div>
      {older.hasFailed && (
        <p role="alert" className="text-center text-sm text-fd-muted-foreground">
          The older releases could not be loaded.{" "}
          <button
            type="button"
            onClick={() => void older.loadPages(isSearching ? olderPageCount : shownPageCount)}
            className="font-medium text-blueprint underline underline-offset-4"
          >
            Try again
          </button>{" "}
          or read them{" "}
          <a
            href={`${repositoryUrl}/releases`}
            className="font-medium text-blueprint underline underline-offset-4"
          >
            on GitHub
          </a>
          .
        </p>
      )}
      {isSearching && foundReleases.length > shownResultCount && (
        <button
          type="button"
          onClick={() => setShownResultCount(shownResultCount + resultStep)}
          className={cn(moreButtonClassName, "justify-self-center")}
        >
          Show more results
        </button>
      )}
      {foundReleases.length === 0 && !hasOlder && !older.isLoading && !older.hasFailed && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-4 py-14 text-center">
          <p className="font-semibold">Nothing found</p>
          <p className="text-sm text-fd-muted-foreground">Try fewer words or another kind.</p>
          <button
            type="button"
            onClick={() => {
              changeSearch("");
              setChosenHeading(null);
            }}
            className="rounded-xl bg-blueprint/10 px-4 py-2 text-sm font-medium transition-colors hover:bg-blueprint/20 max-sm:min-h-11"
          >
            Show every change
          </button>
        </div>
      )}
    </div>
  );
}
