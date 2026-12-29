"use client";

import { GlobeIcon, type LucideIcon, ServerIcon } from "lucide-react";
import { useState } from "react";

import { serverSlides, showcaseSlides } from "@/lib/landing/showcase-slides";
import { cn } from "@/lib/utils";

import type { AppEdition } from "./edition-badge";
import { FeatureShowcase } from "./feature-showcase";

type EditionChoice = { edition: AppEdition; name: string; note: string; Icon: LucideIcon };

const editionChoices: EditionChoice[] = [
  { edition: "browser", name: "Browser", note: "No server, free", Icon: GlobeIcon },
  {
    edition: "server",
    name: "Self-Hosted",
    note: "Your server, free",
    Icon: ServerIcon,
  },
];

/** A server has everything the app on this site has; what it adds comes first. */
const slidesByEdition = {
  browser: showcaseSlides,
  server: [...serverSlides, ...showcaseSlides],
};

/** From tablet width up, 7 tabs in a row, and for a server 6, then 11; the last row is centered. */
const tabListClassNames = {
  browser: "sm:max-w-3xl sm:*:w-[calc(100%/7-0.75rem)]",
  server: "sm:max-w-6xl sm:*:w-[calc(100%/6-0.75rem)] lg:*:w-[calc(100%/11-0.75rem)]",
};

/**
 * The slideshow for either way to run the app. The switch shows only when a release has the
 * server's Docker image (WS-07.9); without one, there is only the app on this site.
 */
export function EditionShowcase({ hasServer }: { hasServer: boolean }) {
  const [edition, setEdition] = useState<AppEdition>("browser");
  return (
    <>
      {hasServer && (
        <div className="relative z-10 mt-8 sm:mt-10 flex justify-center px-4">
          <div
            role="group"
            aria-label="Edition to show"
            className="grid w-full max-w-xl grid-cols-2 gap-1 rounded-xl border bg-fd-card p-1 shadow-sm"
          >
            {editionChoices.map((choice) => {
              const isChosen = choice.edition === edition;
              return (
                <button
                  key={choice.edition}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => setEdition(choice.edition)}
                  className={cn(
                    "flex flex-col items-center gap-0.5 rounded-lg px-2 py-2.5 transition-colors",
                    isChosen
                      ? choice.edition === "server"
                        ? "bg-self-hosted-soft text-fd-foreground"
                        : "bg-blueprint-soft text-fd-foreground"
                      : "text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-foreground",
                  )}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <choice.Icon aria-hidden="true" className="size-4 max-sm:hidden" />
                    {choice.name}
                  </span>
                  <span className="text-xs">{choice.note}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {/* A new slideshow for each choice, so it starts with that choice's first slide. */}
      <FeatureShowcase
        key={edition}
        showcaseId="showcase"
        slides={slidesByEdition[edition]}
        edition={edition}
        tabListName={edition === "server" ? "Self-Hosted features" : "Browser features"}
        demoName="the slides"
        tabListClassName={tabListClassNames[edition]}
      />
    </>
  );
}
