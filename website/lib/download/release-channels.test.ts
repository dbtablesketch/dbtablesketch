import { describe, expect, test } from "bun:test";

import { hasServerFiles, releaseChannelsOf } from "./release-channels";
import type { ShownRelease } from "./shown-release";

describe("releaseChannelsOf", () => {
  const beta: ShownRelease = {
    version: "0.2.0-beta.1",
    channel: "beta",
    releaseDate: "2027-01-20",
    notesUrl: "https://example.test/beta",
    dockerImage: "ghcr.io/dbtablesketch/dbtablesketch:beta",
    dockerTag: "beta",
    archives: [],
    sha256SumsUrl: "https://example.test/beta/SHA256SUMS",
  };
  const stable: ShownRelease = {
    ...beta,
    version: "0.1.0",
    channel: "stable",
    dockerImage: "ghcr.io/dbtablesketch/dbtablesketch:latest",
    dockerTag: "latest",
  };

  test("WS-07.3 before the first stable release only the beta has an image", () => {
    const channels = releaseChannelsOf(beta);
    expect(channels.stable).toBeNull();
    expect(channels.beta?.dockerImage).toBe("ghcr.io/dbtablesketch/dbtablesketch:beta");
  });

  test("WS-07.3 a stable stands beside the newer beta, or alone", () => {
    const channels = releaseChannelsOf({ ...stable, newerBeta: beta });
    expect(channels.stable?.dockerImage).toBe("ghcr.io/dbtablesketch/dbtablesketch:latest");
    expect(channels.beta?.version).toBe("0.2.0-beta.1");
    expect(releaseChannelsOf(stable).beta).toBeNull();
  });

  test("WS-04.1 a beta shown first has the stable release beside it", () => {
    const channels = releaseChannelsOf({ ...beta, newestStable: stable });
    expect(channels.stable?.version).toBe("0.1.0");
    expect(channels.beta?.version).toBe("0.2.0-beta.1");
  });

  test("WS-07.4 the page has files to show while a channel has some", () => {
    const archive = { os: "linux", architecture: "x86_64" } as ShownRelease["archives"][number];
    const stableWithFiles = { ...stable, archives: [archive] };
    expect(hasServerFiles(releaseChannelsOf(beta))).toBe(false);
    expect(hasServerFiles(releaseChannelsOf({ ...beta, archives: [archive] }))).toBe(true);
    expect(hasServerFiles(releaseChannelsOf({ ...stableWithFiles, newerBeta: beta }))).toBe(true);
  });
});
