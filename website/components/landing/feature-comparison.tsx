"use client";

import { CheckIcon, MinusIcon } from "lucide-react";
import { useRef, useState } from "react";

import {
  buttonClassName,
  switchClassName,
  switchOptionClassName,
} from "@/components/control-styles";
import type { ComparisonValue, FeatureGroup } from "@/lib/landing/feature-comparison";
import { cn } from "@/lib/utils";

/** How many features show at first, and how many more each click adds. */
const firstFeatureCount = 12;
const moreFeatureCount = 25;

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
 * Every feature with what each edition has of it. The first ones show, more come with each click,
 * and Show less goes back to the start. All rows are in the page from the beginning, so a search
 * engine and a browser without JavaScript get the whole list.
 */
export function FeatureComparison({ groups }: { groups: FeatureGroup[] }) {
  const [showsDifferences, setShowsDifferences] = useState(false);
  const [shownCount, setShownCount] = useState(firstFeatureCount);
  const top = useRef<HTMLDivElement>(null);

  const listedGroups = groups
    .map((group) => ({
      ...group,
      features: group.features.filter(
        (feature) => !showsDifferences || feature.browser !== feature.server,
      ),
    }))
    .filter((group) => group.features.length > 0);
  const featureCount = (list: FeatureGroup[]) =>
    list.reduce((total, group) => total + group.features.length, 0);
  const listedCount = featureCount(listedGroups);
  const visibleCount = Math.min(shownCount, listedCount);
  const waitingCount = listedCount - visibleCount;

  const views = [
    { showsDifferences: false, name: "All features" },
    { showsDifferences: true, name: "Differences" },
  ];

  let position = 0;
  return (
    <div ref={top} className="mt-8 scroll-mt-20 sm:mt-10">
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
                setShownCount(firstFeatureCount);
              }}
              className={cn("px-4 py-1.5 max-sm:flex-1", switchOptionClassName({ isChosen }))}
            >
              {view.name}
            </button>
          );
        })}
      </div>
      {/* overflow-clip, not hidden: the head of the table sticks below the site's header. */}
      <div className="mt-5 overflow-clip rounded-2xl border bg-fd-card shadow-lg sm:mt-6">
        <table className="w-full table-fixed border-collapse text-sm">
          <colgroup>
            <col />
            <col className="w-20 min-[360px]:w-22 sm:w-44" />
            <col className="w-20 min-[360px]:w-22 sm:w-44" />
          </colgroup>
          <thead className="sticky top-14 z-10 bg-fd-card shadow-[0_1px_0_var(--color-fd-border)]">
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
            const groupStart = position;
            position += group.features.length;
            return (
              <tbody
                key={group.name}
                data-comparison-group={group.name}
                className={cn(groupStart >= visibleCount && "comparison-waiting")}
              >
                <tr className="border-t bg-fd-muted/50">
                  <th
                    scope="rowgroup"
                    colSpan={3}
                    className="px-3 py-2 text-left font-display text-sm font-semibold sm:px-5"
                  >
                    {group.name}
                  </th>
                </tr>
                {group.features.map((feature, index) => (
                  <tr
                    key={feature.name}
                    data-compared-feature={feature.name}
                    className={cn(
                      "border-t",
                      groupStart + index >= visibleCount && "comparison-waiting",
                    )}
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
        <div className="comparison-tools flex flex-wrap items-center gap-2 border-t p-3 sm:px-5">
          {waitingCount > 0 && (
            <button
              type="button"
              onClick={() => setShownCount(visibleCount + moreFeatureCount)}
              className={buttonClassName("soft")}
            >
              Show {Math.min(moreFeatureCount, waitingCount)} more
            </button>
          )}
          {waitingCount > moreFeatureCount && (
            <button
              type="button"
              onClick={() => setShownCount(listedCount)}
              className={buttonClassName("quiet")}
            >
              Show all
            </button>
          )}
          {visibleCount > firstFeatureCount && (
            <button
              type="button"
              onClick={() => {
                setShownCount(firstFeatureCount);
                // The list closes above the button, so the page goes back to its start.
                top.current?.scrollIntoView({ block: "start" });
              }}
              className={buttonClassName("quiet")}
            >
              Show less
            </button>
          )}
          <p aria-live="polite" className="ml-auto text-xs text-fd-muted-foreground tabular-nums">
            {visibleCount} of {listedCount}
          </p>
        </div>
      </div>
    </div>
  );
}
