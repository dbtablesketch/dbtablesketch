// The stable and the beta release the Download page offers side by side (WS-07.3, WS-07.4). Apart
// from shown-release.ts, which reads the release scripts that only the build step can load. Pure
// logic.
import type { ShownRelease } from "./shown-release";

export type ReleaseChannel = ShownRelease["channel"];

/** The release behind each channel; null while the channel has none to offer. */
export type ReleaseChannels = Record<ReleaseChannel, ShownRelease | null>;

/** The newest stable and the newest beta, unless the stable is newer than every beta. */
export function releaseChannelsOf(release: ShownRelease): ReleaseChannels {
  if (release.channel === "beta") {
    return { stable: release.newestStable ?? null, beta: release };
  }
  return { stable: release, beta: release.newerBeta ?? null };
}

/** Whether any channel has files to run without Docker; a beta can come with Docker alone. */
export function hasServerFiles(channels: ReleaseChannels): boolean {
  return [channels.stable, channels.beta].some(
    (release) => release !== null && release.archives.length > 0,
  );
}
