"use client";

import { GitHubLogoIcon } from "@radix-ui/react-icons";
import {
  CircleMinusIcon,
  CirclePlusIcon,
  type LucideIcon,
  RefreshCwIcon,
  TagIcon,
  WrenchIcon,
} from "lucide-react";
import { useId, useState } from "react";

import { type TableColor, TintedIcon, tintStyle } from "@/components/landing/table-tint";
import type { ShownChangelogRelease } from "@/lib/changelog/load-changelog";
import type { GraphLane, GraphRow } from "@/lib/changelog/release-graph-rows";
import { type ChangelogGroup, unreleasedVersion } from "@/lib/changelog/parse-changelog";

import { ChangelogEntryItem } from "./changelog-entry-item";
import { GraphLines, GroupBranch, ReleaseNode } from "./release-graph";

/** How many entries of a group show at first, fewer in older releases, and how many more each click adds. */
const newestEntryCount = 10;
const olderEntryCount = 5;
const moreEntryCount = 20;

const groupLooks: Record<string, { Icon: LucideIcon; color: TableColor }> = {
  Added: { Icon: CirclePlusIcon, color: "teal" },
  Changed: { Icon: RefreshCwIcon, color: "blue" },
  Fixed: { Icon: WrenchIcon, color: "slate" },
};
const otherGroupLook = { Icon: CircleMinusIcon, color: "slate" } as const;

const moreButtonClassName =
  "rounded-xl px-4 py-2 text-sm font-medium transition-colors max-sm:min-h-11";

/** One kind of change in a release, with the rest of a long list behind Show more. */
function GroupCard({
  group,
  lane,
  firstEntryCount,
}: {
  group: ChangelogGroup;
  /** The line of the graph that the release is on. */
  lane: GraphLane;
  firstEntryCount: number;
}) {
  const headingId = useId();
  const [shownCount, setShownCount] = useState(firstEntryCount);
  const { Icon, color } = groupLooks[group.heading] ?? otherGroupLook;
  const waitingCount = Math.max(0, group.entries.length - shownCount);
  return (
    <div data-changelog-group={group.heading} className="relative" style={tintStyle(color)}>
      <GroupBranch lane={lane} />
      <div className="overflow-hidden rounded-2xl border bg-fd-card shadow-sm">
        <h3 id={headingId} className="flex items-center gap-2.5 px-4 py-3 font-semibold sm:px-5">
          <TintedIcon Icon={Icon} className="size-8" />
          {group.heading}
          <span className="ml-auto text-sm font-normal text-fd-muted-foreground tabular-nums">
            {group.entries.length}
          </span>
        </h3>
        <ul aria-labelledby={headingId}>
          {group.entries.map((entry, index) => (
            <ChangelogEntryItem
              key={`${entry.pullRequestNumber}-${entry.text}`}
              entry={entry}
              isHidden={index >= shownCount}
            />
          ))}
        </ul>
        {waitingCount > 0 && (
          <div className="changelog-more flex flex-wrap items-center gap-2 border-t p-3 sm:px-5">
            <button
              type="button"
              onClick={() => setShownCount(shownCount + moreEntryCount)}
              className={`${moreButtonClassName} bg-blueprint/10 hover:bg-blueprint/20`}
            >
              Show {Math.min(moreEntryCount, waitingCount)} more
            </button>
            {waitingCount > moreEntryCount && (
              <button
                type="button"
                onClick={() => setShownCount(group.entries.length)}
                className={`${moreButtonClassName} text-fd-muted-foreground hover:bg-fd-muted hover:text-fd-foreground`}
              >
                Show all {group.entries.length}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** `Dec 29, 2026`, the same wherever the site is built and read. */
function readableDate(releaseDate: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${releaseDate}T00:00:00Z`),
  );
}

type ReleaseSectionProps = {
  release: ShownChangelogRelease;
  isNewest: boolean;
  graphRow: GraphRow;
  /** Whether it stands first and last in the graph, as far as it shows. */
  isFirst: boolean;
  isLast: boolean;
};

/**
 * A release's version, kind and date in one card. On wide screens it stays in view while the
 * changes scroll by; the strip around it hides them, so no text is cut in half beside it.
 */
function ReleaseHeader({
  release,
  headingId,
  lane,
  isNewest,
}: Pick<ReleaseSectionProps, "release" | "isNewest"> & { headingId: string; lane: GraphLane }) {
  const isUnreleased = release.version === unreleasedVersion;
  const isStable = lane === "main";
  return (
    <div className="relative z-[5] py-2 md:sticky md:top-[7.5rem]">
      <div
        aria-hidden="true"
        className="absolute -inset-x-2 top-0 -bottom-3 bg-linear-to-b from-fd-background from-[calc(100%-0.5rem)] to-transparent max-md:hidden"
      />
      <header
        className="relative flex items-center gap-3 rounded-2xl border bg-fd-card p-2.5 pr-3 shadow-sm"
        style={tintStyle(isStable ? "blue" : "teal")}
      >
        <ReleaseNode lane={lane} isNewest={isNewest} />
        <TintedIcon Icon={TagIcon} className="size-10 rounded-xl max-sm:hidden" />
        <div className="min-w-0 flex-1 max-sm:pl-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 id={headingId} className="font-mono text-base font-semibold tracking-tight">
              {release.version}
            </h2>
            {isNewest && !isUnreleased && (
              <span className="rounded-full bg-(--tint)/12 px-2 py-0.5 text-[11px] font-medium">
                Newest
              </span>
            )}
          </div>
          <p className="text-xs text-fd-muted-foreground">
            {isUnreleased ? (
              "Coming in the next release"
            ) : (
              <>
                {isStable ? "Stable" : "Beta"} ·{" "}
                <time dateTime={release.releaseDate}>{readableDate(release.releaseDate)}</time>
              </>
            )}
          </p>
        </div>
        {release.notesUrl !== undefined && (
          <a
            href={release.notesUrl}
            aria-label={`${release.version} on GitHub`}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-fd-muted-foreground transition-colors hover:bg-fd-muted hover:text-fd-foreground max-sm:size-11 max-sm:p-0"
          >
            <GitHubLogoIcon aria-hidden="true" className="size-4" />
            <span className="max-sm:hidden">GitHub</span>
          </a>
        )}
      </header>
    </div>
  );
}

/** One release: its node on main or on the beta branch, then a card for each kind of change. */
export function ReleaseSection({
  release,
  isNewest,
  graphRow,
  isFirst,
  isLast,
}: ReleaseSectionProps) {
  const headingId = `release-${release.version}`;
  return (
    <section
      aria-labelledby={headingId}
      className="relative pb-10 pl-(--inset)"
      data-testid="changelog-release"
    >
      <GraphLines row={graphRow} isFirst={isFirst} isLast={isLast} />
      <ReleaseHeader
        release={release}
        headingId={headingId}
        lane={graphRow.lane}
        isNewest={isNewest}
      />
      <div className="mt-3 grid min-w-0 gap-5">
        {release.groups.map((group) => (
          <GroupCard
            key={group.heading}
            group={group}
            lane={graphRow.lane}
            firstEntryCount={isNewest ? newestEntryCount : olderEntryCount}
          />
        ))}
      </div>
    </section>
  );
}
