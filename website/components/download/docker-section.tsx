import { releaseChannelsOf } from "@/lib/download/release-channels";
import type { ShownRelease } from "@/lib/download/shown-release";

import { DockerSetup } from "./docker-setup";
import { DownloadSection } from "./download-section";

/** WS-07.3: the Docker command first, stable or beta, then the address to open and the setup. */
export function DockerSection({ release }: { release: ShownRelease }) {
  return (
    <DownloadSection
      headingId="docker-heading"
      title="Run it with Docker"
      description="The image holds the whole server: the app, its API and a database. All you need is Docker."
      testId="docker-command"
    >
      <DockerSetup channels={releaseChannelsOf(release)} shownChannel={release.channel} />
    </DownloadSection>
  );
}
