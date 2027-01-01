"use client";

import { CheckIcon, ChevronRightIcon, MinusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { switchClassName, switchOptionClassName } from "@/components/control-styles";
import type { ComparisonValue, FeatureGroup } from "@/lib/landing/feature-comparison";
import { cn } from "@/lib/utils";

/** Yes as a check in the edition's color, no as a dash, and words as they are. */
function ValueCell({ value, className }: { value: ComparisonValue; className: string }) {
  return (
    <td className="px-1.5 py-2.5 text-center text-xs font-medium sm:px-4 sm:text-sm">
      {typeof value === "string" ? (
        value
      ) : value ? (
        <>
          <CheckIcon aria-hidden="true" className={cn("mx-auto size-4.5", className)} />
          <span className="sr-only">Yes</span>
        </>
      ) : (
        <>
          <MinusIcon
            aria-hidden="true"
            className="mx-auto size-4 text-fd-muted-foreground opacity-60"
          />
          <span className="sr-only">No</span>
        </>
      )}
    </td>
  );
}

/**
 * Every feature with what each edition has of it, in groups that open and close, the first one open.
 * The box scrolls under its own head, and at the end of the list the page scrolls on. All rows are in the page from the beginning, so a search
 * engine and a browser without JavaScript get the whole list.
 */
export function FeatureComparison({ groups }: { groups: FeatureGroup[] }) {
  const [showsDifferences, setShowsDifferences] = useState(false);
  const [isAtEnd, setIsAtEnd] = useState(false);
  const [openGroupNames, setOpenGroupNames] = useState<ReadonlySet<string>>(
    () => new Set(groups.slice(0, 1).map((group) => group.name)),
  );
  const scrollBox = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);

  const updateIsAtEnd = () => {
    const box = scrollBox.current;
    if (box !== null) {
      setIsAtEnd(box.scrollTop + box.clientHeight >= box.scrollHeight - 8);
    }
  };

  // A group that opens or closes changes the list's height without a scroll.
  useEffect(() => {
    const observer = new ResizeObserver(updateIsAtEnd);
    if (table.current !== null) {
      observer.observe(table.current);
    }
    return () => observer.disconnect();
  }, []);

  const toggleGroup = (groupName: string) => {
    setOpenGroupNames((names) => {
      const nextNames = new Set(names);
      if (!nextNames.delete(groupName)) {
        nextNames.add(groupName);
      }
      return nextNames;
    });
  };

  const listedGroups = groups
    .map((group) => ({
      ...group,
      features: group.features.filter(
        (feature) => !showsDifferences || feature.browser !== feature.server,
      ),
    }))
    .filter((group) => group.features.length > 0);
  const listedCount = listedGroups.reduce((total, group) => total + group.features.length, 0);

  const views = [
    { showsDifferences: false, name: "All features" },
    { showsDifferences: true, name: "Differences" },
  ];

  return (
    <div className="mt-8 sm:mt-10">
      <div
        role="group"
        aria-label="Features to compare"
        className={cn("comparison-tools flex w-full sm:w-fit", switchClassName)}
      >
        {views.map((view) => {
          const isChosen = view.showsDifferences === showsDifferences;
          return (
            <button
              key={view.name}
              type="button"
              aria-pressed={isChosen}
              onClick={() => {
                setShowsDifferences(view.showsDifferences);
                scrollBox.current?.scrollTo({ top: 0 });
              }}
              className={cn("px-4 py-1.5 max-sm:flex-1", switchOptionClassName({ isChosen }))}
            >
              {view.name}
            </button>
          );
        })}
      </div>
      <div className="mt-5 overflow-hidden rounded-2xl border bg-fd-card shadow-lg sm:mt-6">
        <div className="relative">
          <div
            ref={scrollBox}
            role="region"
            aria-label="Every feature of both editions"
            tabIndex={0}
            onScroll={updateIsAtEnd}
            className="relative max-h-[min(46rem,80svh)] overflow-y-auto [scrollbar-color:var(--color-fd-border)_transparent] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blueprint"
          >
            <table ref={table} className="w-full table-fixed border-collapse text-sm">
              <colgroup>
                <col />
                <col className="w-20 min-[360px]:w-22 sm:w-44" />
                <col className="w-20 min-[360px]:w-22 sm:w-44" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-fd-card shadow-[0_1px_0_var(--color-fd-border)]">
                <tr>
                  <th scope="col" className="px-3 py-3 text-left font-semibold sm:px-5">
                    Feature
                  </th>
                  <th
                    scope="col"
                    className="px-1 py-3 text-center text-xs font-semibold text-blueprint sm:text-sm"
                  >
                    Browser
                  </th>
                  <th
                    scope="col"
                    className="px-1 py-3 text-center text-xs font-semibold text-self-hosted sm:text-sm"
                  >
                    Self-Hosted
                  </th>
                </tr>
              </thead>
              {listedGroups.map((group) => {
                const isOpen = openGroupNames.has(group.name);
                return (
                  <tbody key={group.name} data-comparison-group={group.name}>
                    <tr className="border-t bg-fd-muted/50">
                      <th scope="rowgroup" colSpan={3} className="p-0 text-left">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleGroup(group.name)}
                          className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-display text-sm font-semibold transition-colors hover:bg-fd-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blueprint sm:px-5"
                        >
                          <ChevronRightIcon
                            aria-hidden="true"
                            className={cn(
                              "size-4 shrink-0 text-fd-muted-foreground motion-safe:transition-transform",
                              isOpen && "rotate-90",
                            )}
                          />
                          {group.name}
                          <span className="ml-auto font-sans text-xs font-normal text-fd-muted-foreground tabular-nums">
                            {group.features.length}
                            <span className="sr-only"> features</span>
                          </span>
                        </button>
                      </th>
                    </tr>
                    {group.features.map((feature) => (
                      <tr
                        key={feature.name}
                        data-compared-feature={feature.name}
                        className={cn("border-t", !isOpen && "comparison-closed")}
                      >
                        <th
                          scope="row"
                          lang="en"
                          className="px-3 py-2.5 text-left font-normal hyphens-auto [hyphenate-limit-chars:12_5_4] break-words text-fd-foreground max-[359px]:text-[13px] sm:px-5"
                        >
                          {feature.name}
                        </th>
                        <ValueCell value={feature.browser} className="text-blueprint" />
                        <ValueCell value={feature.server} className="text-self-hosted" />
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-linear-to-t from-fd-card to-transparent transition-opacity",
              isAtEnd && "opacity-0",
            )}
          />
        </div>
        <p
          aria-live="polite"
          className="border-t px-3 py-2.5 text-right text-xs text-fd-muted-foreground tabular-nums sm:px-5"
        >
          {listedCount} {showsDifferences ? "differences" : "features"}
        </p>
      </div>
    </div>
  );
}
