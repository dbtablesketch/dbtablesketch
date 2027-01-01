// The badge above the landing page's heading. It names the release that is out, so that it is never
// older than the release: nobody has to change it for 1.0.0 or for the one after that.
import type { ShownRelease } from "../download/shown-release";

export type ReleaseBadge = {
  /** On every screen. */
  text: string;
  /** Goes on after it where there is room, hidden on a phone. */
  continuation: string;
};

export function releaseBadge(
  shownRelease: Pick<ShownRelease, "version" | "channel"> | null,
): ReleaseBadge {
  if (shownRelease === null) {
    return { text: "open source", continuation: ", see what is new" };
  }
  return shownRelease.channel === "stable"
    ? { text: `version ${shownRelease.version}`, continuation: " is out, see what is in it" }
    : { text: `in beta: ${shownRelease.version}`, continuation: ", see what is in it" };
}
