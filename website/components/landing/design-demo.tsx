"use client";

import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  MousePointer2Icon,
  PauseIcon,
  PlayIcon,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import {
  demoBoard,
  type DemoDirection,
  type DemoFrame,
  demoFrames,
  finishedDemoFrame,
  usersCodeLines,
  usersTable,
} from "@/lib/landing/design-demo-frames";
import { cn } from "@/lib/utils";

import { schemaHeaderHeight, schemaRowHeight, SchemaTableCard } from "./schema-table-card";

/** How long the finished diagram stands before the demo first plays. */
const firstWaitMs = 900;

/** Every line of the finished code, so the panel keeps its height while lines come and go. */
const codeLineHeight = 24;
const codeMinHeight = (usersCodeLines.length + finishedDemoFrame.codeLines.length) * codeLineHeight;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(onChange: () => void) {
  const mediaQuery = window.matchMedia(reducedMotionQuery);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

/** Whether the visitor asks for less motion; true on the server, so nothing plays by itself. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => true,
  );
}

/** One line of DBML: keywords in blue, types and comments muted, settings amber. */
function DbmlLine({ text }: { text: string }) {
  if (text.startsWith("//")) {
    return <span className="text-fd-muted-foreground">{text}</span>;
  }
  const [, keyword, afterKeyword] = /^(Table|Ref:)(.*)$/.exec(text) ?? [];
  if (keyword !== undefined) {
    return (
      <>
        <span className="text-blueprint">{keyword}</span>
        {afterKeyword}
      </>
    );
  }
  const [, name, type, setting] = /^(\s+\S*)(\s+[^\s[]*)?(\s*\[.*)?$/.exec(text) ?? [];
  if (name === undefined) {
    return text;
  }
  return (
    <>
      {name}
      <span className="text-fd-muted-foreground">{type}</span>
      <span className="text-key">{setting}</span>
    </>
  );
}

function CodePanel({ frame }: { frame: DemoFrame }) {
  const lines = [
    ...usersCodeLines.map((text) => ({ text, isChanged: false, hasCaret: false })),
    ...frame.codeLines.map((text, index) => ({
      text,
      isChanged: frame.changedLines.includes(index),
      hasCaret: frame.caretLine === index,
    })),
  ];
  return (
    <pre className="flex-1 overflow-hidden py-5 font-mono text-[13px] leading-6">
      <code className="block" style={{ minHeight: codeMinHeight }}>
        {lines.map((line, index) => (
          <span
            key={index}
            className={cn(
              "block border-l-2 border-transparent pr-5 pl-[18px]",
              line.isChanged && "border-blueprint bg-row-alternate",
            )}
          >
            <DbmlLine text={line.text} />
            {line.hasCaret && (
              <span
                aria-hidden="true"
                className="terminal-caret ml-px inline-block h-4 w-0.5 bg-blueprint align-text-bottom"
              />
            )}
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}

/** The relationship from users.id to orders.user_id, with its "one" bar and crow's foot. */
function RelationshipLine() {
  const startX = demoBoard.usersTable.left + demoBoard.usersTable.width;
  const startY = demoBoard.usersTable.top + schemaHeaderHeight + schemaRowHeight / 2;
  const endX = demoBoard.secondTable.left;
  const endY = demoBoard.secondTable.top + schemaHeaderHeight + schemaRowHeight * 1.5;
  const middleX = (startX + endX) / 2;
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 text-blueprint"
      width={demoBoard.width}
      height={demoBoard.height}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d={`M${startX} ${startY} C${middleX} ${startY}, ${middleX} ${endY}, ${endX} ${endY}`} />
      <path d={`M${startX + 8} ${startY - 6} V${startY + 6}`} />
      <path
        d={`M${endX - 10} ${endY} L${endX} ${endY - 6} M${endX - 10} ${endY} L${endX} ${endY + 6}`}
      />
    </svg>
  );
}

function CanvasPanel({ frame }: { frame: DemoFrame }) {
  const changedColumns = new Set(frame.changedColumns);
  return (
    <div className="blueprint-grid flex flex-1 items-center justify-center py-6">
      {/* Laid out on a fixed board and scaled to fit phones, as the hero's diagram is. */}
      <div className="h-[189px] w-[273px] min-[400px]:h-[247px] min-[400px]:w-[357px] sm:h-[290px] sm:w-[420px]">
        <div
          className="relative origin-top-left scale-[0.65] min-[400px]:scale-[0.85] sm:scale-100"
          style={{ width: demoBoard.width, height: demoBoard.height }}
        >
          {frame.hasCanvasRelationship && <RelationshipLine />}
          <SchemaTableCard
            tableName={usersTable.name}
            className="absolute"
            style={demoBoard.usersTable}
            columns={[...usersTable.columns]}
          />
          {frame.canvasTable !== null && (
            <SchemaTableCard
              tableName={frame.canvasTable.name}
              isSelected
              className="absolute"
              style={demoBoard.secondTable}
              columns={frame.canvasTable.columns.map((column) => ({
                ...column,
                isChanged: changedColumns.has(column.name),
              }))}
            />
          )}
          {frame.pointer !== null && (
            <MousePointer2Icon
              aria-hidden="true"
              className="absolute top-0 left-0 size-5 fill-fd-foreground text-fd-background motion-safe:transition-transform motion-safe:duration-500"
              style={{ transform: `translate(${frame.pointer.left}px, ${frame.pointer.top}px)` }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function DirectionArrow({ direction }: { direction: DemoDirection }) {
  const Icon =
    direction === "canvas-to-code"
      ? ArrowRightIcon
      : direction === "code-to-canvas"
        ? ArrowLeftIcon
        : ArrowLeftRightIcon;
  return <Icon aria-hidden="true" className="size-5 rotate-90 text-blueprint lg:rotate-0" />;
}

const directionLabels = {
  "canvas-to-code": "drawing",
  "code-to-canvas": "typing",
};

/**
 * The canvas and the code of one diagram, following each other in a loop: a table drawn on the
 * left is written on the right, then columns typed on the right appear on the left. It plays only
 * while it is in view, can be paused, and with reduced motion on it shows the finished diagram
 * until the visitor presses Play.
 */
export function DesignDemo() {
  const container = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const [isInView, setIsInView] = useState(false);
  /** What the visitor chose with the button; null leaves it to their motion setting. */
  const [chosenPlaying, setChosenPlaying] = useState<boolean | null>(null);
  /** Null before the demo has played, when the finished diagram shows. */
  const [frameIndex, setFrameIndex] = useState<number | null>(null);

  const isPlaying = chosenPlaying ?? !prefersReducedMotion;
  const frame = frameIndex === null ? finishedDemoFrame : demoFrames[frameIndex]!;

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => setIsInView(entries.at(-1)?.isIntersecting ?? false),
      { threshold: 0.4 },
    );
    if (container.current) {
      observer.observe(container.current);
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isPlaying || !isInView) {
      return;
    }
    const waitMs = frameIndex === null ? firstWaitMs : demoFrames[frameIndex]!.durationMs;
    const timer = setTimeout(() => {
      setFrameIndex(frameIndex === null ? 0 : (frameIndex + 1) % demoFrames.length);
    }, waitMs);
    return () => clearTimeout(timer);
  }, [isPlaying, isInView, frameIndex]);

  return (
    <div
      ref={container}
      data-design-demo={isPlaying ? "playing" : "paused"}
      className="mt-10 grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_5rem_minmax(0,1fr)]"
    >
      <figure
        data-two-ways="canvas"
        className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-fd-background"
      >
        <figcaption className="border-b px-4 py-2 font-mono text-xs text-fd-muted-foreground">
          canvas
        </figcaption>
        <CanvasPanel frame={frame} />
      </figure>
      <div className="flex flex-col items-center justify-center gap-1 font-mono text-xs text-fd-muted-foreground">
        <DirectionArrow direction={frame.direction} />
        <span>{frame.direction === null ? "in sync" : directionLabels[frame.direction]}</span>
        <button
          type="button"
          onClick={() => setChosenPlaying(!isPlaying)}
          className="mt-2 inline-flex items-center gap-1.5 rounded-md border bg-fd-card px-2 py-1 text-fd-foreground transition-colors hover:bg-fd-accent"
        >
          {isPlaying ? (
            <PauseIcon aria-hidden="true" className="size-3" />
          ) : (
            <PlayIcon aria-hidden="true" className="size-3" />
          )}
          {isPlaying ? "Pause" : "Play"}
          <span className="sr-only"> the demo</span>
        </button>
      </div>
      <figure
        data-two-ways="code"
        className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-fd-background"
      >
        <figcaption className="border-b px-4 py-2 font-mono text-xs text-fd-muted-foreground">
          code · DBML
        </figcaption>
        <CodePanel frame={frame} />
        <p className="border-t px-4 py-2 text-xs text-fd-muted-foreground">
          With suggestions while you type, and mistakes listed with their line.
        </p>
      </figure>
    </div>
  );
}
