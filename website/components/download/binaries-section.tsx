import { osGroups } from "@/lib/download/download-commands";
import type { ShownRelease } from "@/lib/download/shown-release";

import { DownloadSection } from "./download-section";
import { OsFirstBinaries } from "./os-first-binaries";

/**
 * WS-07.4: one entry per archive grouped by OS, the visitor's OS first (WS-07.5), each with its
 * download link, size, SHA-256 and commands, and one link to SHA256SUMS. Nothing for a release
 * that has Docker alone.
 */
export function BinariesSection({ release }: { release: ShownRelease }) {
  if (release.archives.length === 0) {
    return null;
  }
  return (
    <DownloadSection
      headingId="binaries-heading"
      title="Or run it without Docker"
      description={
        <>
          One file to unpack and start, with nothing to install. It keeps its data in a{" "}
          <code>data</code> folder where you start it.
        </>
      }
      testId="binaries"
    >
      <div className="grid gap-3">
        <OsFirstBinaries groups={osGroups(release.archives)} />
        <p className="text-sm text-fd-muted-foreground">
          To check a file, download{" "}
          <a
            className="font-mono text-blueprint underline underline-offset-4"
            href={release.sha256SumsUrl}
          >
            SHA256SUMS
          </a>{" "}
          into the same folder and run the check command listed with the file.
        </p>
      </div>
    </DownloadSection>
  );
}
