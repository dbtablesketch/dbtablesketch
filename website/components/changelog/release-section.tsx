"use client";

import {
  CircleMinusIcon,
  CirclePlusIcon,
  type LucideIcon,
  RefreshCwIcon,
  WrenchIcon,
} from "lucide-react";
import { useId, useState } from "react";

import { type TableColor, TintedIcon, tintStyle } from "@/components/landing/table-tint";
import type { ShownChangelogRelease } from "@/lib/changelog/load-changelog";
import { type ChangelogGroup, unreleasedVersion } from "@/lib/changelog/parse-changelog";

import { ChangelogEntryItem } from "./changelog-entry-item";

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
function GroupCard({ group, firstEntryCount }: { group: ChangelogGroup; firstEntryCount: number }) {
  const headingId = useId();
  const [shownCount, setShownCount] = useState(firstEntryCount);
  const { Icon, color } = groupLooks[group.heading] ?? otherGroupLook;
  const waitingCount = Math.max(0, group.entries.length - shownCount);
  return (
    <div
      data-changelog-group={group.heading}
      className="overflow-hidden rounded-2xl border bg-fd-card shadow-sm"
      style={tintStyle(color)}
    >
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
  );
}

/** `Dec 29, 2026`, the same wherever the site is built and read. */
function readableDate(releaseDate: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${releaseDate}T00:00:00Z`),
  );
}

type ReleaseSectionProps = { release: ShownChangelogRelease; isNewest: boolean };

/** One release: its version and date, which stay in view beside its changes on wide screens. */
export function ReleaseSection({ release, isNewest }: ReleaseSectionProps) {
  const isUnreleased = release.version === unreleasedVersion;
  const headingId = `release-${release.version}`;
  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-4 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-8"
      data-testid="changelog-release"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:sticky lg:top-36 lg:flex-col lg:items-start lg:self-start">
        <h2 id={headingId} className="scroll-mt-36 text-xl font-bold tracking-tight">
          {release.version}
        </h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-fd-muted-foreground">
          {isUnreleased ? (
            "coming in the next release"
          ) : (
            <time dateTime={release.releaseDate}>{readableDate(release.releaseDate)}</time>
          )}
          {isNewest && !isUnreleased && (
            <span className="rounded-full bg-blueprint/10 px-2 py-0.5 text-xs font-medium text-fd-foreground">
              Newest
            </span>
          )}
        </p>
        {release.notesUrl !== undefined && (
          <a
            href={release.notesUrl}
            className="text-sm text-blueprint underline-offset-4 hover:underline max-lg:ml-auto"
          >
            <span className="sr-only">{release.version} </span>on GitHub
          </a>
        )}
      </div>
      <div className="grid min-w-0 gap-5">
        {release.groups.map((group) => (
          <GroupCard
            key={group.heading}
            group={group}
            firstEntryCount={isNewest ? newestEntryCount : olderEntryCount}
          />
        ))}
      </div>
    </section>
  );
}
