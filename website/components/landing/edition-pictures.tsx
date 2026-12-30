import { HardDriveIcon, MousePointer2Icon, ServerIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { selfHostedTint, TintedIcon } from "./table-tint";
import { WindowBar, WindowPicture } from "./window-picture";

/** A person's initial and name, in their color. */
function PersonTag({ name, className }: { name: string; className: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-fd-card py-0.5 pr-2.5 pl-0.5 text-xs font-medium shadow-md">
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-full text-[11px] font-semibold text-fd-background",
          className,
        )}
      >
        {name[0]}
      </span>
      {name}
    </span>
  );
}

/** Browser: one person, one window, and the diagram kept inside it. */
export function BrowserEditionPicture() {
  return (
    <div
      role="img"
      aria-label="One person, Shibbir, with a diagram open in a browser window. It is saved in that browser."
      className="flex aspect-[4/3] items-center justify-center p-4 sm:aspect-auto sm:px-6 sm:pt-8 sm:pb-12 lg:aspect-[16/11] lg:p-6"
    >
      <div className="relative w-full max-w-md sm:max-lg:max-w-xl">
        <div className="overflow-hidden rounded-xl border border-blueprint/50 bg-fd-background shadow-lg">
          <WindowBar />
          <WindowPicture screenshot="canvas" imageClassName="w-full" />
        </div>
        <div className="absolute inset-x-3 -bottom-3 flex items-center justify-between">
          <PersonTag name="Shibbir" className="bg-blueprint" />
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-fd-card px-2.5 py-1 text-xs font-medium shadow-md">
            <HardDriveIcon aria-hidden="true" className="size-3.5 text-blueprint" />
            Saved here
          </span>
        </div>
      </div>
    </div>
  );
}

const teammates = [
  {
    name: "Shibbir",
    tagClassName: "bg-blueprint",
    borderClassName: "border-blueprint",
    pointerClassName: "top-[30%] left-[24%] fill-blueprint",
    lineColor: "var(--blueprint)",
    /** From the server down to the window, in the lines' own coordinates. */
    line: "M260 4 V26 Q260 40 246 40 H94 Q80 40 80 54 V80",
  },
  {
    name: "Raihan",
    tagClassName: "bg-key",
    borderClassName: "border-key",
    pointerClassName: "top-[56%] left-[60%] fill-key",
    lineColor: "var(--key)",
    line: "M260 4 V80",
  },
  {
    name: "Rezaul",
    tagClassName: "bg-(--table-slate)",
    borderClassName: "border-(--table-slate)",
    pointerClassName: "top-[34%] left-[68%] fill-(--table-slate)",
    lineColor: "var(--table-slate)",
    line: "M260 4 V26 Q260 40 274 40 H426 Q440 40 440 54 V80",
  },
];

/** Self-Hosted: one server that keeps the diagram, and three people joined to it. */
export function SelfHostedEditionPicture() {
  return (
    <div
      role="img"
      aria-label="One server that keeps the diagram, connected to three people, Shibbir, Raihan and Rezaul, who all have it open at the same time."
      className="flex aspect-[4/3] flex-col items-center justify-center p-4 sm:aspect-auto sm:px-6 sm:pt-8 sm:pb-12 lg:aspect-[16/11] lg:p-6"
    >
      <div
        className="flex items-center gap-3 rounded-xl border border-self-hosted/40 bg-fd-card px-3 py-2.5 shadow-lg"
        style={selfHostedTint}
      >
        <TintedIcon Icon={ServerIcon} />
        <span className="text-left">
          <span className="block text-sm font-semibold">Your server</span>
          <span className="block font-mono text-[11px] text-fd-foreground/80">
            keeps the diagram
          </span>
        </span>
        <span className="ml-1 flex flex-col gap-1">
          {[0, 1, 2].map((light) => (
            <span key={light} className="size-1.5 rounded-full bg-self-hosted" />
          ))}
        </span>
      </div>
      <svg
        aria-hidden="true"
        viewBox="0 0 520 84"
        preserveAspectRatio="none"
        className="h-10 w-full sm:h-16"
        fill="none"
      >
        {teammates.map((teammate) => (
          <path
            key={teammate.name}
            d={teammate.line}
            stroke={teammate.lineColor}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            className="relationship-line"
          />
        ))}
      </svg>
      <div className="grid w-full grid-cols-3 gap-2 sm:gap-4">
        {teammates.map((teammate) => (
          <div key={teammate.name} className="relative">
            <div
              className={cn(
                "relative overflow-hidden rounded-lg border bg-fd-background shadow-lg",
                teammate.borderClassName,
              )}
            >
              <WindowBar />
              <div className="aspect-[4/3] overflow-hidden">
                <WindowPicture
                  screenshot="stage"
                  imageClassName="w-[300%] translate-x-[-41%] translate-y-[-3%]"
                />
              </div>
              <MousePointer2Icon
                aria-hidden="true"
                className={cn(
                  "absolute size-4 text-fd-background sm:size-5",
                  teammate.pointerClassName,
                )}
              />
            </div>
            <div className="absolute inset-x-0 -bottom-3 flex justify-center">
              <PersonTag name={teammate.name} className={teammate.tagClassName} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
