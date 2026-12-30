"use client";

import {
  buttonClassName,
  switchClassName,
  switchOptionClassName,
} from "@/components/control-styles";
import type { ReleaseChannel, ReleaseChannels } from "@/lib/download/release-channels";
import { cn } from "@/lib/utils";

const channelOptions: { channel: ReleaseChannel; name: string; missing: string }[] = [
  { channel: "stable", name: "Stable", missing: "Not released yet" },
  { channel: "beta", name: "Beta", missing: "None newer than stable" },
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
    <div
      role="group"
      aria-label={label}
      className={cn("grid w-full max-w-md grid-cols-2", switchClassName)}
    >
      {channelOptions.map(({ channel, name, missing }) => {
        const isChosen = channel === chosenChannel;
        return (
          <button
            key={channel}
            type="button"
            aria-pressed={isChosen}
            onClick={() => onChoose(channel)}
            className={cn(
              "flex flex-col items-center gap-0.5 px-2 py-2.5",
              switchOptionClassName({ isChosen, color: "server" }),
            )}
          >
            {name}{" "}
            <span className="text-xs font-normal">{channels[channel]?.version ?? missing}</span>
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
      className="grid justify-items-start gap-4 rounded-2xl border border-dashed p-5 sm:p-6"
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
        className={cn("max-sm:w-full", buttonClassName("soft"))}
      >
        {isStable ? "Show the beta" : "Show the stable release"}
      </button>
    </div>
  );
}
