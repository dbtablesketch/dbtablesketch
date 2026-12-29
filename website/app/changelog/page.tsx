import type { Metadata } from "next";

import { ChangelogBrowser } from "@/components/changelog/changelog-browser";
import { loadChangelog } from "@/lib/changelog/load-changelog";

export const metadata: Metadata = {
  title: "Changelog",
  description: "What changed in each DBTableSketch release.",
};

/** Without JavaScript nothing opens, so every entry shows whole and the tools are left out. */
const noScriptStyle = `
li.changelog-waiting { display: flex; }
div.changelog-waiting { display: block; }
.changelog-clamped { display: block; overflow: visible; }
.changelog-tools, .changelog-more { display: none; }
`;

/** What each GitHub release changed, read when the site is built (WS-06). */
export default function ChangelogPage() {
  const releases = loadChangelog();

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 pt-12 pb-16 sm:pt-16">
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
      {releases.length > 0 && <ChangelogBrowser releases={releases} />}
    </div>
  );
}
