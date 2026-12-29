"use client";

import { MousePointer2Icon } from "lucide-react";

import type { BoardPlace } from "@/lib/landing/demo-movement";
import { teamBoard, type TeamDemoFrame, teamDemoFrames } from "@/lib/landing/team-demo-frames";
import { cn } from "@/lib/utils";

import { DemoPlayButton, useDemoPlayback } from "./demo-playback";
import { schemaHeaderHeight, schemaRowHeight, SchemaTableCard } from "./schema-table-card";
import { selfHostedTint, TintedGrid } from "./table-tint";

const firstPerson = {
  name: "Shibbir",
  colorClassName: "bg-blueprint",
  pointerClassName: "fill-blueprint",
};
const secondPerson = {
  name: "Raihan",
  colorClassName: "bg-key",
  pointerClassName: "fill-key",
};

type Person = typeof firstPerson;

/** Another person's pointer with their name, in their color, as the editor shows it. */
function NamedPointer({ person, place }: { person: Person; place: BoardPlace }) {
  return (
    <span
      className="absolute top-0 left-0 flex items-start"
      style={{ transform: `translate(${place.left}px, ${place.top}px)` }}
    >
      <MousePointer2Icon className={cn("size-5 text-fd-background", person.pointerClassName)} />
      <span
        className={cn(
          "mt-3.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-fd-background",
          person.colorClassName,
        )}
      >
        {person.name}
      </span>
    </span>
  );
}

/** From customers.id round the right side to invoices.customer_id, wherever invoices is. */
function CustomerRelationshipLine({ invoicesPlace }: { invoicesPlace: BoardPlace }) {
  const startX = teamBoard.customersTable.left + teamBoard.customersTable.width;
  const startY = teamBoard.customersTable.top + schemaHeaderHeight + schemaRowHeight / 2;
  const endX = invoicesPlace.left + teamBoard.invoicesWidth;
  const endY = invoicesPlace.top + schemaHeaderHeight + schemaRowHeight * 1.5;
  const bendX = Math.max(startX, endX) + 32;
  return (
    <svg
      className="absolute inset-0 overflow-visible text-blueprint"
      width={teamBoard.width}
      height={teamBoard.height}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d={`M${startX} ${startY} C${bendX} ${startY}, ${bendX} ${endY}, ${endX} ${endY}`} />
      <path d={`M${startX + 8} ${startY - 6} V${startY + 6}`} />
      <path
        d={`M${endX + 10} ${endY} L${endX} ${endY - 6} M${endX + 10} ${endY} L${endX} ${endY + 6}`}
      />
    </svg>
  );
}

function TeamBoard({ frame }: { frame: TeamDemoFrame }) {
  return (
    <div
      className="relative shrink-0 max-[359px]:scale-[0.8]"
      style={{ width: teamBoard.width, height: teamBoard.height }}
    >
      <CustomerRelationshipLine invoicesPlace={frame.invoicesPlace} />
      <SchemaTableCard
        tableName="customers"
        isSelected={frame.isCustomersSelected}
        className="absolute"
        style={teamBoard.customersTable}
        columns={[
          { name: "id", type: "bigint", key: "primary" },
          { name: "email", type: "varchar" },
          ...(frame.hasNameColumn
            ? [{ name: "name", type: "varchar", isChanged: frame.changedColumn === "name" }]
            : []),
        ]}
      />
      <SchemaTableCard
        tableName="invoices"
        color="teal"
        className={cn("absolute", frame.isInvoicesSelected && "border-key ring-2 ring-key/30")}
        style={{ ...frame.invoicesPlace, width: teamBoard.invoicesWidth }}
        columns={[
          { name: "id", type: "bigint", key: "primary" },
          { name: "customer_id", type: "bigint", key: "foreign" },
          { name: "paid_at", type: "timestamp" },
          ...(frame.hasTotalColumn
            ? [{ name: "total", type: "decimal", isChanged: frame.changedColumn === "total" }]
            : []),
        ]}
      />
      <NamedPointer person={firstPerson} place={frame.firstPointer} />
      <NamedPointer person={secondPerson} place={frame.secondPointer} />
    </div>
  );
}

/**
 * Two people changing one diagram at the same moment. The picture is decorative, since the list
 * beside it says the same in words; only its Pause and Play button is read out.
 */
export function TeamDemo() {
  const { container, frame, isPlaying, togglePlaying } = useDemoPlayback(teamDemoFrames);
  return (
    <div
      ref={container}
      data-team-demo={isPlaying ? "playing" : "paused"}
      className="flex min-w-0 flex-col gap-2"
    >
      <div
        aria-hidden="true"
        className="flex flex-1 flex-col overflow-hidden rounded-2xl border bg-fd-background shadow-lg"
      >
        <div className="flex items-center border-b px-4 py-2 font-mono text-xs text-fd-muted-foreground">
          billing
          <span className="ml-auto flex -space-x-1.5">
            {[firstPerson, secondPerson].map((person) => (
              <span
                key={person.name}
                className={cn(
                  "flex size-6 items-center justify-center rounded-full border-2 border-fd-background text-[11px] font-semibold text-fd-background",
                  person.colorClassName,
                )}
              >
                {person.name[0]}
              </span>
            ))}
          </span>
        </div>
        <div
          className="relative flex flex-1 items-center justify-center overflow-hidden py-8"
          style={selfHostedTint}
        >
          <TintedGrid />
          <TeamBoard frame={frame} />
        </div>
      </div>
      <DemoPlayButton
        isPlaying={isPlaying}
        onToggle={togglePlaying}
        demoName="the team demo"
        className="self-center"
      />
    </div>
  );
}
