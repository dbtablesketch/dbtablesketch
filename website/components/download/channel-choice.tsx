"use client";

import type { ReleaseChannel, ReleaseChannels } from "@/lib/download/release-channels";
import { cn } from "@/lib/utils";

const channelOptions: {
  channel: ReleaseChannel;
  name: string;
  description: string;
  missing: string;
}[] = [
  {
    channel: "stable",
    name: "Stable",
    description: "For everyday work. Tried in a beta first.",
    missing: "Not released yet",
  },
  {
    channel: "beta",
    name: "Beta",
    description: "New features first. It changes more often.",
    missing: "None newer than stable",
  },
];

/** The switch between the stable and the beta release, each with its version. */
export function ChannelChoice({
  channels,
  chosenChannel,
  onChoose,
  label,
}: {
  channels: ReleaseChannels;
  chosenChannel: ReleaseChannel;
  onChoose: (channel: ReleaseChannel) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid gap-3 sm:grid-cols-2">
      {channelOptions.map(({ channel, name, description, missing }) => {
        const isChosen = channel === chosenChannel;
        return (
          <button
            key={channel}
            type="button"
            aria-pressed={isChosen}
            onClick={() => onChoose(channel)}
            className={cn(
              "grid gap-1 rounded-xl border px-4 py-3 text-left transition-colors",
              isChosen ? "border-(--tint) bg-(--tint)/8" : "bg-fd-card hover:border-(--tint)/50",
            )}
          >
            <span className="flex flex-wrap items-center justify-between gap-x-3">
              <span className="flex items-center gap-2.5 font-semibold">
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-4 items-center justify-center rounded-full border",
                    isChosen ? "border-(--tint)" : "border-fd-muted-foreground",
                  )}
                >
                  {isChosen && <span className="size-2 rounded-full bg-(--tint)" />}
                </span>
                {name}
              </span>
              <span className="font-mono text-xs text-fd-muted-foreground">
                {channels[channel]?.version ?? missing}
              </span>
            </span>
            <span className="pl-6.5 text-sm text-fd-muted-foreground">{description}</span>
          </button>
        );
      })}
    </div>
  );
}

/** What stands in place of a release while a channel has no release of its own. */
export function MissingRelease({
  channel,
  onShowOther,
}: {
  channel: ReleaseChannel;
  onShowOther: () => void;
}) {
  const isStable = channel === "stable";
  return (
    <div
      className="grid justify-items-start gap-4 rounded-xl border border-dashed p-5 sm:p-6"
      data-testid="missing-release"
    >
      <div className="grid gap-1">
        <h3 className="font-semibold">
          {isStable ? "There is no stable release yet" : "No beta is newer than the stable release"}
        </h3>
        <p className="max-w-2xl text-sm text-fd-muted-foreground">
          {isStable
            ? "DBTableSketch is in beta. Once the first stable release is out, it is here."
            : "The stable release has everything the last beta had. The next beta will be here."}
        </p>
      </div>
      <button
        type="button"
        onClick={onShowOther}
        className="rounded-lg border border-(--tint)/30 bg-(--tint)/10 px-3.5 py-2 text-sm font-semibold transition-colors hover:border-(--tint)/50 hover:bg-(--tint)/18 max-sm:min-h-11 max-sm:w-full"
      >
        {isStable ? "Show the beta" : "Show the stable release"}
      </button>
    </div>
  );
}
