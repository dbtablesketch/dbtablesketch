"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";

import { selfHostedTint } from "@/components/landing/table-tint";
import {
  dockerComposeCommand,
  dockerComposeFile,
  dockerRunCommand,
  serverAddress,
} from "@/lib/download/download-commands";
import type { ReleaseChannel, ReleaseChannels } from "@/lib/download/release-channels";
import type { ShownRelease } from "@/lib/download/shown-release";

import { ChannelChoice, MissingRelease } from "./channel-choice";
import { StartServerBox } from "./start-server-box";

function SetupStep({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="group relative grid min-w-0 gap-2 pb-8 last:pb-0 sm:pl-14">
      <span
        aria-hidden="true"
        className="absolute top-10 bottom-1 left-4 w-px bg-fd-border group-last:hidden max-sm:hidden"
      />
      <h3 className="flex min-h-8 items-center gap-3 font-semibold">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--tint)/12 font-mono text-sm text-(--tint) sm:absolute sm:top-0 sm:left-0"
        >
          {number}
        </span>
        {title}
      </h3>
      {children}
    </li>
  );
}

/** The three steps that start one channel's server, and what its image is. */
function DockerSteps({ release }: { release: ShownRelease }) {
  const facts = [
    { name: "Image", value: release.dockerImage },
    { name: "Runs on", value: "amd64 and arm64" },
    { name: "Port", value: "8080" },
    { name: "Data volume", value: "dbtablesketch-data" },
  ];
  return (
    <>
      <ol style={selfHostedTint} className="grid min-w-0">
        <SetupStep number={1} title="Start the server">
          <StartServerBox
            dockerCommand={dockerRunCommand(release)}
            composeFile={dockerComposeFile(release)}
            composeCommand={dockerComposeCommand}
            notes={{
              docker: "Your diagrams stay in the volume when you replace the container.",
              compose: (
                <>
                  Save the file as <code>compose.yaml</code>, put a long random text in place of{" "}
                  <code>change-me</code>, then run the command in the same folder.
                </>
              ),
            }}
          />
        </SetupStep>
        <SetupStep number={2} title="Open it in your browser">
          <p className="text-sm text-fd-muted-foreground">
            Go to <code className="font-mono text-fd-foreground">{serverAddress}</code>, or the
            address of the machine it runs on.
          </p>
        </SetupStep>
        <SetupStep number={3} title="Create the admin account">
          <p className="text-sm text-fd-muted-foreground">
            The first visit opens the setup: your name, email and a password. Then invite the
            others.
          </p>
        </SetupStep>
      </ol>
      <dl className="grid gap-px overflow-hidden rounded-xl border bg-fd-border sm:grid-cols-2 lg:grid-cols-[2fr_1fr_0.6fr_1.2fr]">
        {facts.map((fact) => (
          <div key={fact.name} className="grid content-start gap-1 bg-fd-card px-4 py-3">
            <dt className="text-xs text-fd-muted-foreground">{fact.name}</dt>
            <dd className="font-mono text-[13px] [overflow-wrap:anywhere]">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** Stable or beta, then how to start the chosen one. It opens on the release the page shows. */
export function DockerSetup({
  channels,
  shownChannel,
}: {
  channels: ReleaseChannels;
  shownChannel: ReleaseChannel;
}) {
  const [chosenChannel, setChosenChannel] = useState<ReleaseChannel>(shownChannel);
  const release = channels[chosenChannel];
  const hasBoth = channels.stable !== null && channels.beta !== null;
  return (
    <div style={selfHostedTint} className="grid min-w-0 gap-6" data-channel={chosenChannel}>
      <ChannelChoice
        channels={channels}
        chosenChannel={chosenChannel}
        onChoose={setChosenChannel}
        label="Which release to run with Docker"
      />
      {release === null ? (
        <MissingRelease
          channel={chosenChannel}
          onShowOther={() => setChosenChannel(shownChannel)}
        />
      ) : (
        <DockerSteps release={release} />
      )}
      {hasBoth && chosenChannel === "beta" && (
        <p className="text-sm text-fd-muted-foreground">
          Moving a stable server to the beta?{" "}
          <Link
            className="text-blueprint underline underline-offset-4"
            href="/docs/self-hosting/backup-and-upgrade"
          >
            Make a backup first
          </Link>
          : an older version does not start on a database that a newer one has updated.
        </p>
      )}
    </div>
  );
}
