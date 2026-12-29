import type { Metadata } from "next";

import { ChangelogBrowser } from "@/components/changelog/changelog-browser";
import { newestReleaseCount, olderPageCount } from "@/lib/changelog/changelog-pages";
import { countByHeading } from "@/lib/changelog/changelog-view";
import { loadChangelog } from "@/lib/changelog/load-changelog";
import { repositoryUrl } from "@/lib/community-links";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata: Metadata = pageMetadata({
  path: "/changelog/",
  title: "Changelog",
  description:
    "What is new in each release of DBTableSketch, the open source ER diagram tool: features, changes and fixes, with a search.",
});

/** Without JavaScript nothing opens, so every entry shows whole and the tools are left out. */
const noScriptStyle = `
li.changelog-waiting { display: flex; }
.changelog-clamped { display: block; overflow: visible; }
.changelog-tools, .changelog-more { display: none; }
`;

/** What each GitHub release changed, read when the site is built (WS-06). */
export default function ChangelogPage() {
  const releases = loadChangelog();
  const olderFileCount = olderPageCount(releases.length);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-12 pb-16 sm:pt-16">
      <noscript>
        <style>{noScriptStyle}</style>
      </noscript>
      <header className="grid gap-3">
        <h1 className="text-4xl font-bold tracking-tight">Changelog</h1>
        <p className="max-w-2xl text-fd-muted-foreground sm:text-lg">
          What is new in each release, newest first. A beta lists what it adds to the release before
          it.
        </p>
      </header>
      {releases.length > 0 && (
        <ChangelogBrowser
          newestReleases={releases.slice(0, newestReleaseCount)}
          olderPageCount={olderFileCount}
          counts={countByHeading(releases)}
          hasStable={releases.some((release) => release.channel === "stable")}
        />
      )}
      {olderFileCount > 0 && (
        <noscript>
          <p>
            Older releases are{" "}
            <a className="text-blueprint underline" href={`${repositoryUrl}/releases`}>
              on GitHub
            </a>
            .
          </p>
        </noscript>
      )}
    </div>
  );
}
