import { ChevronDownIcon, HistoryIcon } from "lucide-react";
import Link from "next/link";

import { selfHostedTint, TintedIcon } from "@/components/landing/table-tint";
import { repositoryUrl } from "@/lib/community-links";
import type { OlderRelease } from "@/lib/download/shown-release";
import { readableDate } from "@/lib/readable-date";

import { CopyCommandButton } from "./copy-command-button";

/** More than these stay on GitHub, so the page never grows without end. */
const listedReleaseCount = 10;

/** The releases before the ones the page offers, closed until somebody needs one. */
export function OlderVersions({ releases }: { releases: OlderRelease[] }) {
  if (releases.length === 0) {
    return null;
  }
  return (
    <details
      style={selfHostedTint}
      className="group min-w-0 overflow-hidden rounded-xl border bg-fd-card shadow-sm"
      data-testid="older-versions"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3.5 p-4 transition-colors hover:bg-fd-muted sm:px-5 [&::-webkit-details-marker]:hidden">
        <TintedIcon Icon={HistoryIcon} />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-semibold">See older versions</span>
          <span className="text-sm text-fd-muted-foreground">
            For a server that stays on one version, or to go back to one.
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-fd-muted-foreground group-open:rotate-180 motion-safe:transition-transform"
        />
      </summary>
      <div className="border-t">
        <p className="px-4 py-4 text-sm text-fd-muted-foreground sm:px-5">
          Put the image in place of the one in your Docker command or <code>compose.yaml</code>. An
          older version does not start on a database that a newer one has updated:{" "}
          <Link
            className="text-blueprint underline underline-offset-4"
            href="/docs/self-hosting/backup-and-upgrade#going-back"
          >
            how to go back
          </Link>
          .
        </p>
        <ul className="divide-y border-t">
          {releases.slice(0, listedReleaseCount).map((release) => (
            <li
              key={release.version}
              data-older-version={release.version}
              className="grid items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5 md:grid-cols-[11rem_minmax(0,1fr)_auto]"
            >
              <div>
                <p className="flex items-center gap-2.5 font-mono text-sm font-semibold">
                  {release.version}
                  {release.channel === "beta" && (
                    <span className="rounded-full bg-blueprint/12 px-2 py-0.5 font-sans text-[11px] font-medium text-blueprint">
                      Beta
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-fd-muted-foreground">
                  <time dateTime={release.releaseDate}>{readableDate(release.releaseDate)}</time>
                </p>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                <code className="min-w-0 font-mono text-[13px] [overflow-wrap:anywhere] max-md:flex-1">
                  {release.dockerImage}
                </code>
                <CopyCommandButton
                  text={release.dockerImage}
                  label={`Copy the image of ${release.version}`}
                />
              </div>
              <a
                className="text-sm text-blueprint underline underline-offset-4 max-md:justify-self-start"
                href={release.notesUrl}
                aria-label={`Release notes of ${release.version}`}
              >
                Release notes
              </a>
            </li>
          ))}
        </ul>
        <p className="border-t px-4 py-3.5 text-sm sm:px-5">
          <a
            className="text-blueprint underline underline-offset-4"
            href={`${repositoryUrl}/releases`}
          >
            All releases on GitHub
          </a>
        </p>
      </div>
    </details>
  );
}
