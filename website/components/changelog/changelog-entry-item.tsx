"use client";

import { ChevronDownIcon } from "lucide-react";
import { type MouseEvent, useId, useState } from "react";

import { isServerEntry, shortEntryLength, splitLead } from "@/lib/changelog/changelog-view";
import type { ChangelogEntry } from "@/lib/changelog/parse-changelog";
import { repositoryUrl } from "@/lib/community-links";
import { cn } from "@/lib/utils";

import { EntryText } from "./entry-text";

/**
 * One entry: its first statement stands out, and a long one shows two lines until it is opened. The
 * whole text is always on the page, so the browser's own search and pages without JavaScript have it.
 */
export function ChangelogEntryItem({
  entry,
  isHidden,
}: {
  entry: ChangelogEntry;
  /** Whether it waits behind Show more. */
  isHidden: boolean;
}) {
  const textId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const isLong = entry.text.length > shortEntryLength;
  const { lead, rest } = splitLead(entry.text);

  /** A click anywhere on the row opens it, but not one on a link or at the end of a selection. */
  const onRowClick = (event: MouseEvent) => {
    const isOnControl = (event.target as Element).closest("a, button") !== null;
    if (isLong && !isOnControl && window.getSelection()?.isCollapsed !== false) {
      setIsOpen(!isOpen);
    }
  };

  return (
    <li
      data-waiting={isHidden || undefined}
      onClick={onRowClick}
      className={cn(
        "flex items-start gap-2 border-t py-3 pr-2 pl-4 sm:pl-5",
        isHidden && "changelog-waiting",
        isLong && "cursor-pointer transition-colors hover:bg-fd-muted/40",
      )}
    >
      <div className="min-w-0 flex-1 py-1">
        <p
          id={textId}
          className={cn(
            "text-sm leading-6 text-fd-muted-foreground",
            isLong && !isOpen && "changelog-clamped",
          )}
        >
          {isServerEntry(entry) && (
            <span className="mr-2 inline-block rounded-full bg-self-hosted/10 px-2 text-[11px] leading-5 font-medium text-fd-foreground">
              Self-Hosted
            </span>
          )}
          <span className="font-medium text-fd-foreground">
            <EntryText text={lead} />
          </span>
          <EntryText text={rest} />
          {entry.pullRequestNumber !== null && (
            <>
              {" "}
              <a
                className="text-blueprint underline underline-offset-4"
                href={`${repositoryUrl}/pull/${entry.pullRequestNumber}`}
              >
                #{entry.pullRequestNumber}
              </a>
            </>
          )}
        </p>
      </div>
      {isLong && (
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={textId}
          aria-describedby={textId}
          aria-label={isOpen ? "Show less" : "Show all of it"}
          onClick={() => setIsOpen(!isOpen)}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-fd-muted-foreground transition-colors hover:bg-fd-muted hover:text-fd-foreground sm:size-8"
        >
          <ChevronDownIcon
            aria-hidden="true"
            className={cn(
              "size-4 motion-safe:transition-transform motion-safe:duration-200",
              isOpen && "rotate-180",
            )}
          />
        </button>
      )}
    </li>
  );
}
