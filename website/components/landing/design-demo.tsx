"use client";

import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  CodeIcon,
  type LucideIcon,
  MousePointer2Icon,
  SquareMousePointerIcon,
} from "lucide-react";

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

import { DbmlLine } from "./dbml-line";
import { DemoPlayButton, useDemoPlayback } from "./demo-playback";
import { schemaHeaderHeight, schemaRowHeight, SchemaTableCard } from "./schema-table-card";
import { type TableColor, TintedGrid, TintedIcon, tintStyle } from "./table-tint";

/** Every line of the finished code, so the panel keeps its height while lines come and go. */
const finishedLineCount = usersCodeLines.length + finishedDemoFrame.codeLines.length;

/** Fades what a deletion takes away, before the next frame is without it. */
const leavingClassName = "opacity-0 motion-safe:transition-opacity motion-safe:duration-300";

function CodePanel({ frame }: { frame: DemoFrame }) {
  const lines = [
    ...usersCodeLines.map((text) => ({
      text,
      isChanged: false,
      isLeaving: false,
      hasCaret: false,
    })),
    ...frame.codeLines.map((text, index) => ({
      text,
      isChanged: frame.changedLines.includes(index),
      isLeaving: frame.isCodeLeaving,
      hasCaret: frame.caretLine === index,
    })),
  ];
  return (
    <pre className="flex-1 overflow-hidden py-3 font-mono text-xs leading-(--code-line-height) [--code-line-height:19px] sm:py-5 sm:text-[13px] sm:[--code-line-height:24px]">
      <code
        className="block"
        style={{ minHeight: `calc(var(--code-line-height) * ${finishedLineCount})` }}
      >
        {lines.map((line, index) => (
          <span
            key={index}
            className={cn(
              "block border-l-2 border-transparent pr-5 pl-[18px]",
              line.isChanged && "border-blueprint bg-row-alternate",
              line.isLeaving && leavingClassName,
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
    <div className="relative flex flex-1 items-center justify-center py-3 sm:py-6">
      <TintedGrid />
      {/* Laid out on a fixed board and scaled to fit phones, as the hero's diagram is. */}
      <div className="h-[189px] w-[273px] min-[400px]:h-[247px] min-[400px]:w-[357px] relative sm:h-[290px] sm:w-[420px] max-[319px]:h-[160px] max-[319px]:w-[231px]">
        <div
          className="relative origin-top-left scale-[0.65] max-[319px]:scale-[0.55] min-[400px]:scale-[0.85] sm:scale-100"
          style={{ width: demoBoard.width, height: demoBoard.height }}
        >
          {frame.hasCanvasRelationship && (
            <div className={cn("demo-appear", frame.isCanvasLeaving && leavingClassName)}>
              <RelationshipLine />
            </div>
          )}
          <SchemaTableCard
            tableName={usersTable.name}
            className="absolute"
            style={demoBoard.usersTable}
            columns={[...usersTable.columns]}
          />
          {frame.canvasTable !== null && (
            <div className={cn("demo-appear", frame.isCanvasLeaving && leavingClassName)}>
              <SchemaTableCard
                tableName={frame.canvasTable.name}
                color="teal"
                isSelected
                className="absolute"
                style={demoBoard.secondTable}
                columns={frame.canvasTable.columns.map((column) => ({
                  ...column,
                  isChanged: changedColumns.has(column.name),
                }))}
              />
            </div>
          )}
          <div
            aria-hidden="true"
            className={cn(
              "absolute top-0 left-0 motion-safe:transition-[transform,opacity] motion-safe:duration-500",
              !frame.isPointerVisible && "opacity-0",
            )}
            style={{ transform: `translate(${frame.pointer.left}px, ${frame.pointer.top}px)` }}
          >
            <MousePointer2Icon className="size-5 fill-fd-foreground text-fd-background" />
            <kbd
              className={cn(
                "absolute top-5 left-4 rounded-md border bg-fd-popover px-1.5 py-0.5 font-mono text-[11px] leading-4 text-fd-foreground shadow-md motion-safe:transition-opacity motion-safe:duration-200",
                !frame.isDeletePressed && "opacity-0",
              )}
            >
              Delete
            </kbd>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The name of one side, with its icon in the side's color. */
function PanelTitle({ Icon, title }: { Icon: LucideIcon; title: string }) {
  return (
    <figcaption className="flex items-center gap-2.5 border-b bg-(--tint)/5 px-3 py-2.5 text-sm font-semibold">
      <TintedIcon Icon={Icon} className="size-7" />
      {title}
    </figcaption>
  );
}

const canvasColor: TableColor = "blue";
const codeColor: TableColor = "teal";

function DirectionArrow({ direction }: { direction: DemoDirection }) {
  const Icon =
    direction === "canvas-to-code"
      ? ArrowRightIcon
      : direction === "code-to-canvas"
        ? ArrowLeftIcon
        : ArrowLeftRightIcon;
  return <Icon aria-hidden="true" className="size-5 rotate-90 text-blueprint lg:rotate-0" />;
}

/** How long the finished diagram stands before the demo first moves on. */
const firstPictureMs = 2000;

const directionLabels = {
  "canvas-to-code": "drawing",
  "code-to-canvas": "typing",
};

/**
 * The canvas and the code of one diagram, following each other in a loop: a table drawn on the
 * left is written on the right, then columns typed on the right appear on the left. Deleting the
 * table leads back to where the drawing starts, so the loop has no visible end. It plays only
 * while it is in view, can be paused, and with reduced motion on it shows the finished diagram
 * until the visitor presses Play.
 */
export function DesignDemo() {
  const { container, frame, isPlaying, togglePlaying } = useDemoPlayback(demoFrames, {
    firstWaitMs: firstPictureMs,
  });
  return (
    <div
      ref={container}
      data-design-demo={isPlaying ? "playing" : "paused"}
      className="mt-8 sm:mt-10 grid items-stretch gap-1 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_5rem_minmax(0,1fr)]"
    >
      <figure
        data-two-ways="canvas"
        className="rise-into-view flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-fd-background shadow-lg"
        style={tintStyle(canvasColor)}
      >
        <PanelTitle Icon={SquareMousePointerIcon} title="Canvas" />
        <CanvasPanel frame={frame} />
      </figure>
      <div className="flex items-center justify-center gap-2 lg:flex-col lg:gap-1 font-mono text-xs text-fd-muted-foreground">
        <span className="flex size-11 items-center justify-center rounded-full border bg-fd-card shadow-md">
          <DirectionArrow direction={frame.direction} />
        </span>
        <span>{frame.direction === null ? "in sync" : directionLabels[frame.direction]}</span>
        <DemoPlayButton
          isPlaying={isPlaying}
          onToggle={togglePlaying}
          demoName="the demo"
          className="lg:mt-2"
        />
      </div>
      <figure
        data-two-ways="code"
        className="rise-into-view flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-fd-background shadow-lg"
        style={tintStyle(codeColor)}
      >
        <PanelTitle Icon={CodeIcon} title="Code · DBML" />
        <CodePanel frame={frame} />
        <p className="border-t px-4 py-2 text-xs text-fd-muted-foreground max-sm:hidden">
          With suggestions while you type, and mistakes listed with their line.
        </p>
      </figure>
    </div>
  );
}
