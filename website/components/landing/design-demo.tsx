"use client";

import { ArrowLeftIcon, ArrowLeftRightIcon, ArrowRightIcon, MousePointer2Icon } from "lucide-react";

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

import { DemoPlayButton, useDemoPlayback } from "./demo-playback";
import { schemaHeaderHeight, schemaRowHeight, SchemaTableCard } from "./schema-table-card";

/** Every line of the finished code, so the panel keeps its height while lines come and go. */
const finishedLineCount = usersCodeLines.length + finishedDemoFrame.codeLines.length;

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
    <div className="blueprint-grid flex flex-1 items-center justify-center py-3 sm:py-6">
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
  const { container, frame, isPlaying, togglePlaying } = useDemoPlayback(demoFrames);
  return (
    <div
      ref={container}
      data-design-demo={isPlaying ? "playing" : "paused"}
      className="mt-8 sm:mt-10 grid items-stretch gap-1 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_5rem_minmax(0,1fr)]"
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
      <div className="flex items-center justify-center gap-2 lg:flex-col lg:gap-1 font-mono text-xs text-fd-muted-foreground">
        <DirectionArrow direction={frame.direction} />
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
        className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-fd-background"
      >
        <figcaption className="border-b px-4 py-2 font-mono text-xs text-fd-muted-foreground">
          code · DBML
        </figcaption>
        <CodePanel frame={frame} />
        <p className="border-t px-4 py-2 text-xs text-fd-muted-foreground max-sm:hidden">
          With suggestions while you type, and mistakes listed with their line.
        </p>
      </figure>
    </div>
  );
}
