"use client";

import {
  EraserIcon,
  HandIcon,
  HighlighterIcon,
  type LucideIcon,
  MoveUpRightIcon,
  PenIcon,
  PointerIcon,
  SquareIcon,
  TypeIcon,
  XIcon,
} from "lucide-react";

import { basePath } from "@/lib/base-path";
import {
  presentationDrawings,
  type PresentationFrame,
  presentationFrames,
  presentationStage,
  type PresentationTool,
} from "@/lib/landing/presentation-demo-frames";
import { cn } from "@/lib/utils";

import { DemoPlayButton, useDemoPlayback } from "./demo-playback";

const drawingColor = "var(--table-rose)";
const highlighterColor = "var(--table-amber)";

/** The tools of the app's own bar, in its order; those the demo uses light up. */
const barTools: { id: PresentationTool | "pan" | "pen" | "eraser"; Icon: LucideIcon }[] = [
  { id: "pan", Icon: HandIcon },
  { id: "pen", Icon: PenIcon },
  { id: "highlighter", Icon: HighlighterIcon },
  { id: "laser", Icon: PointerIcon },
  { id: "arrow", Icon: MoveUpRightIcon },
  { id: "box", Icon: SquareIcon },
  { id: "text", Icon: TypeIcon },
  { id: "eraser", Icon: EraserIcon },
];

const barColors = ["rose", "blue", "green", "amber"];

/** The bar at the bottom of presentation mode, with the tool in use marked. */
function PresentationBar({ frame }: { frame: PresentationFrame }) {
  const usedColor = frame.tool === "highlighter" ? "amber" : "rose";
  return (
    <div
      aria-hidden="true"
      className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border bg-fd-card/95 p-1.5 text-fd-muted-foreground shadow-xl sm:bottom-5 sm:gap-1"
    >
      {barTools.map(({ id, Icon }) => (
        <span
          key={id}
          data-tool={id}
          className={cn(
            "flex size-7 items-center justify-center rounded-md sm:size-8",
            id === frame.tool && "bg-blueprint-soft text-blueprint",
          )}
        >
          <Icon className="size-4" />
        </span>
      ))}
      <span className="mx-1 hidden h-5 w-px bg-fd-border md:block" />
      {barColors.map((color) => (
        <span
          key={color}
          className={cn(
            "hidden size-8 items-center justify-center rounded-md md:flex",
            color === usedColor && "bg-blueprint-soft",
          )}
        >
          <span className="size-3.5 rounded-full" style={{ background: `var(--table-${color})` }} />
        </span>
      ))}
      <span className="mx-1 hidden h-5 w-px bg-fd-border md:block" />
      <span className="hidden items-center gap-1.5 px-2 text-xs font-medium whitespace-nowrap text-fd-foreground md:flex">
        <XIcon className="size-3.5" />
        Stop presenting
      </span>
    </div>
  );
}

/** What has been drawn so far, over the diagram and in its coordinates. */
function Drawings({ frame }: { frame: PresentationFrame }) {
  const { box, arrow, text, highlight } = presentationDrawings;
  const arrowLeft = arrow.start.left + (arrow.end.left - arrow.start.left) * frame.arrowShare;
  const arrowTop = arrow.start.top + (arrow.end.top - arrow.start.top) * frame.arrowShare;
  const arrowAngle =
    (Math.atan2(arrow.end.top - arrow.start.top, arrow.end.left - arrow.start.left) * 180) /
    Math.PI;
  const highlightLeft =
    highlight.start.left + (highlight.end.left - highlight.start.left) * frame.highlightShare;
  const writtenText = text.content.slice(0, Math.round(text.content.length * frame.textShare));
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${presentationStage.width} ${presentationStage.height}`}
      className="absolute inset-0 size-full"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {frame.highlightShare > 0 && (
        <path
          d={`M${highlight.start.left} ${highlight.start.top} H${highlightLeft}`}
          stroke={highlighterColor}
          strokeWidth="17"
          strokeOpacity="0.45"
        />
      )}
      {frame.boxShare > 0 && (
        <rect
          x={box.left}
          y={box.top}
          width={box.width * frame.boxShare}
          height={box.height * frame.boxShare}
          rx="4"
          stroke={drawingColor}
          strokeWidth="4.5"
        />
      )}
      {frame.arrowShare > 0 && (
        <g stroke={drawingColor} strokeWidth="4.5">
          <path d={`M${arrow.start.left} ${arrow.start.top} L${arrowLeft} ${arrowTop}`} />
          <path
            d="M-16 -10 L0 0 L-16 10"
            transform={`translate(${arrowLeft} ${arrowTop}) rotate(${arrowAngle})`}
          />
        </g>
      )}
      {writtenText !== "" && (
        <text
          x={text.left}
          y={text.top}
          fill={drawingColor}
          fontSize="27"
          fontWeight="600"
          className="font-sans"
        >
          {writtenText}
        </text>
      )}
      {frame.laserTrail.map((place, index) => (
        <circle
          key={index}
          cx={place.left}
          cy={place.top}
          r={2 + (index / frame.laserTrail.length) * 6}
          fill={drawingColor}
          fillOpacity={0.08 + (index / frame.laserTrail.length) * 0.4}
        />
      ))}
      {frame.tool === "laser" && (
        <>
          <circle
            cx={frame.pointer.left}
            cy={frame.pointer.top}
            r="17"
            fill={drawingColor}
            fillOpacity="0.25"
          />
          <circle cx={frame.pointer.left} cy={frame.pointer.top} r="8" fill={drawingColor} />
        </>
      )}
    </svg>
  );
}

/**
 * Presentation mode, explained with itself: a real screenshot of the diagram alone, and the tools
 * drawing on it in a loop. Phones see the part of the diagram the drawings are on.
 */
export function PresentationDemo() {
  const { container, frame, isPlaying, togglePlaying } = useDemoPlayback(presentationFrames);
  return (
    <div
      ref={container}
      data-presentation-demo={isPlaying ? "playing" : "paused"}
      className="mt-8 sm:mt-10 flex flex-col items-center gap-2"
    >
      <div className="relative w-full">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-24 -inset-y-20 opacity-30"
          style={{
            background: "radial-gradient(50% 50% at 50% 50%, var(--table-rose), transparent)",
          }}
        />
        <div className="relative aspect-square w-full overflow-hidden rounded-xl border bg-fd-background shadow-2xl sm:aspect-[1440/860]">
          <div className="absolute top-0 left-[-95%] aspect-[1440/860] w-[240%] sm:left-0 sm:w-full">
            {(["light", "dark"] as const).map((theme) => (
              // A plain image: the site is a static export with no image service.
              <img
                key={theme}
                src={`${basePath}/landing/stage-${theme}.webp`}
                width={2160}
                height={1290}
                loading="lazy"
                decoding="async"
                alt="The Online shop diagram in presentation mode, with a box and an arrow at the orders table, the words Every checkout starts here, and the payment status highlighted."
                className={cn(
                  "size-full",
                  theme === "light" ? "block dark:hidden" : "hidden dark:block",
                )}
              />
            ))}
            <Drawings frame={frame} />
          </div>
          <PresentationBar frame={frame} />
        </div>
      </div>
      <DemoPlayButton
        isPlaying={isPlaying}
        onToggle={togglePlaying}
        demoName="the presentation demo"
      />
    </div>
  );
}
