import { hasServerFiles, releaseChannelsOf } from "@/lib/download/release-channels";
import type { ShownRelease } from "@/lib/download/shown-release";

import { BinariesSetup } from "./binaries-setup";
import { DownloadSection } from "./download-section";

/**
 * WS-07.4: the files of the stable or the beta release, for a server without Docker. Nothing while
 * every release the page offers has Docker alone.
 */
export function BinariesSection({ release }: { release: ShownRelease }) {
  const channels = releaseChannelsOf(release);
  if (!hasServerFiles(channels)) {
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
      <BinariesSetup channels={channels} shownChannel={release.channel} />
    </DownloadSection>
  );
}
