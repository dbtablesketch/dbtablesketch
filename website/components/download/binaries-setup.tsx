"use client";

import { useState } from "react";

import { selfHostedTint } from "@/components/landing/table-tint";
import { osGroups } from "@/lib/download/download-commands";
import type { ReleaseChannel, ReleaseChannels } from "@/lib/download/release-channels";
import type { ShownRelease } from "@/lib/download/shown-release";

import { ChannelChoice, MissingRelease } from "./channel-choice";
import { OsFirstBinaries } from "./os-first-binaries";

/** One release's files grouped by OS, the visitor's OS first (WS-07.5), and its SHA256SUMS. */
function ReleaseFiles({ release }: { release: ShownRelease }) {
  if (release.archives.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-5 text-sm text-fd-muted-foreground sm:p-6">
        <span className="font-mono text-fd-foreground">{release.version}</span> comes with Docker
        alone. Use the Docker command above.
      </p>
    );
  }
  return (
    <div className="grid min-w-0 gap-3">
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
  );
}

/** Stable or beta, then the files of the chosen one. It opens on the release the page shows. */
export function BinariesSetup({
  channels,
  shownChannel,
}: {
  channels: ReleaseChannels;
  shownChannel: ReleaseChannel;
}) {
  const [chosenChannel, setChosenChannel] = useState<ReleaseChannel>(shownChannel);
  const release = channels[chosenChannel];
  return (
    <div style={selfHostedTint} className="grid min-w-0 gap-6" data-channel={chosenChannel}>
      <ChannelChoice
        channels={channels}
        chosenChannel={chosenChannel}
        onChoose={setChosenChannel}
        label="Which release to run without Docker"
      />
      {release === null ? (
        <MissingRelease
          channel={chosenChannel}
          onShowOther={() => setChosenChannel(shownChannel)}
        />
      ) : (
        <ReleaseFiles release={release} />
      )}
    </div>
  );
}
