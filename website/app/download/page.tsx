import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { badgeClassName } from "@/components/control-styles";
import { AfterSetupSection } from "@/components/download/after-setup-section";
import { BinariesSection } from "@/components/download/binaries-section";
import { DockerSection } from "@/components/download/docker-section";
import { InstallWithAi } from "@/components/download/install-with-ai";
import { OlderVersions } from "@/components/download/older-versions";
import { loadShownRelease } from "@/lib/download/load-shown-release";
import { pageMetadata } from "@/lib/page-metadata";
import { appUrl } from "@/lib/layout.shared";
import { selfHostedTint } from "@/components/landing/table-tint";
import { readableDate } from "@/lib/readable-date";

export const metadata: Metadata = pageMetadata({
  path: "/download/",
  title: "Download and self-host",
  description:
    "Run DBTableSketch, the open source ER diagram tool, on your own server with one Docker command or Docker Compose. Free, with every feature.",
});

/**
 * The Download page (WS-07): the shown release's Docker command, then its binaries while it
 * has any, the Install with AI prompt (WS-07.7) and the docs for what comes next.
 */
export default function DownloadPage() {
  const release = loadShownRelease();
  // Without a release the build step `scripts/remove-download-page.ts` deletes what this
  // renders, so `/download/` answers the site's 404 (WS-07.1, D4 of the download-page plan).
  if (release === null) {
    notFound();
  }

  return (
    <div
      className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-14 px-4 pt-12 pb-20 sm:gap-16 sm:pt-16"
      style={selfHostedTint}
    >
      <header className="grid gap-4" data-testid="download-header">
        <h1 className="text-4xl font-bold tracking-tight">Download DBTableSketch</h1>
        <p className="max-w-2xl text-fd-muted-foreground sm:text-lg">
          Run it on your own server and design together, with the data on your infrastructure. Every
          feature is free.
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-fd-muted-foreground">
          <span className="font-mono font-semibold text-fd-foreground" data-testid="version">
            {release.version}
          </span>
          {release.channel === "beta" ? (
            <span className={badgeClassName} data-testid="beta-label">
              Beta
            </span>
          ) : null}
          <span>
            Released <time dateTime={release.releaseDate}>{readableDate(release.releaseDate)}</time>
          </span>
          <a className="text-blueprint underline underline-offset-4" href={release.notesUrl}>
            Release notes
          </a>
        </p>
      </header>
      <DockerSection release={release} />
      <BinariesSection release={release} />
      <OlderVersions releases={release.olderReleases ?? []} />
      <InstallWithAi release={release} />
      <AfterSetupSection />
      <p className="rounded-2xl border border-dashed px-5 py-4 text-sm text-fd-muted-foreground">
        Working alone?{" "}
        <a className="font-medium text-blueprint underline underline-offset-4" href={appUrl}>
          Open the app in your browser
        </a>
        . It needs no server and no account.
      </p>
    </div>
  );
}
