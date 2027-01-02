"use client";

import { ChevronDownIcon } from "lucide-react";
import { type MouseEvent, useId, useState } from "react";

import { badgeClassName } from "@/components/control-styles";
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
  topic,
  isHidden,
}: {
  entry: ChangelogEntry;
  /** The topic that begins with this entry, which stands above it. */
  topic?: string;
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
        {topic !== undefined && (
          <h4 className="mb-2 text-sm font-semibold text-blueprint">{topic}</h4>
        )}
        <p
          id={textId}
          className={cn(
            "text-sm leading-6 text-fd-muted-foreground",
            isLong && !isOpen && "changelog-clamped",
          )}
        >
          {isServerEntry(entry) && (
            <span className={cn(badgeClassName, "mr-2 bg-self-hosted/12")}>Self-Hosted</span>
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
