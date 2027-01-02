import { MousePointer2Icon, ServerIcon } from "lucide-react";
import Link from "next/link";

import { buttonClassName } from "@/components/control-styles";
import type { ShownRelease } from "@/lib/download/shown-release";
import { releaseBadge } from "@/lib/landing/release-badge";
import { appUrl, downloadPageUrl } from "@/lib/layout.shared";

import { HeroDiagram } from "./hero-diagram";

/**
 * The landing page's first screen: what DBTableSketch does today, beside a schema on its grid.
 * Open the app is its only button until a release has a Docker image; with the shown release
 * (WS-07.2, which always has one) a Self-host button beside it opens `/download/` (WS-07.9).
 */
export function HeroSection({ shownRelease }: { shownRelease: ShownRelease | null }) {
  const badge = releaseBadge(shownRelease);
  return (
    // Clipped at the sides only: the diagram's grid and glow run out softly around it.
    <section id="hero" className="relative overflow-x-clip">
      <div className="mx-auto grid grid-cols-1 w-full max-w-6xl items-center gap-10 sm:gap-12 px-4 pt-10 pb-12 sm:pb-16 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_auto] xl:pt-24">
        <div className="flex flex-col items-start gap-6">
          <Link
            href="/changelog"
            data-testid="release-badge"
            className="inline-flex items-center gap-2 rounded-full border bg-fd-card px-3 py-1 font-mono text-xs text-fd-muted-foreground transition-colors hover:text-fd-foreground"
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-key" />
            <span>
              -- {badge.text}
              <span className="max-sm:hidden">{badge.continuation}</span>
            </span>
          </Link>
          <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl lg:text-5xl xl:text-6xl">
            Design your database on a{" "}
            <span className="font-mono font-semibold text-blueprint">canvas</span> or in{" "}
            <span className="font-mono font-semibold text-blueprint">code</span>
          </h1>
          <p className="max-w-xl text-lg text-fd-muted-foreground">
            A free, open source ER diagram tool and database schema designer. Draw your ERD on the
            canvas or write it as DBML, start from a schema you already have, and export SQL,
            migrations or an image.
          </p>
          <div className="flex w-full items-center gap-3 max-sm:flex-wrap max-sm:*:flex-1 max-sm:*:whitespace-nowrap">
            <a href={appUrl} className={buttonClassName("primary", "large")}>
              <MousePointer2Icon aria-hidden="true" className="size-4" />
              Open the app
            </a>
            {shownRelease !== null && (
              <a href={downloadPageUrl} className={buttonClassName("secondary", "large")}>
                <ServerIcon aria-hidden="true" className="size-4" />
                Self-host
              </a>
            )}
          </div>
          <p className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-xs text-fd-muted-foreground *:whitespace-nowrap">
            <span>runs in your browser ·</span>
            <span>no account needed ·</span>
            <span>Apache-2.0</span>
          </p>
        </div>
        <HeroDiagram />
      </div>
    </section>
  );
}
