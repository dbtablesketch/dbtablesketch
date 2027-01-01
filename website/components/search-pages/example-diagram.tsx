import { FolderIcon } from "lucide-react";

import { SchemaTableCard } from "@/components/landing/schema-table-card";
import { TintedGrid, tintStyle } from "@/components/landing/table-tint";
import { exampleBoard, relationshipLine } from "@/lib/search-pages/relationship-line";
import type { ExampleGroup, ExampleNote, SearchPageExample } from "@/lib/search-pages/search-pages";

/** The board's scale at each width: as large as fits beside the page's edges. */
const boardScaleClassName =
  "[--board-scale:0.5] max-[319px]:[--board-scale:0.4] min-[380px]:[--board-scale:0.65] sm:[--board-scale:1] lg:[--board-scale:0.85] xl:[--board-scale:1]";

/** A table group as the canvas shows it: a dashed region with its name and its number of tables. */
function GroupRegion({ name, color, left, top, width, height, tableNames }: ExampleGroup) {
  return (
    <div
      className="absolute rounded-xl border-2 border-dashed border-(--tint)/35 bg-(--tint)/6 font-mono text-[12px]"
      style={{ left, top, width, height, ...tintStyle(color) }}
    >
      <p className="flex h-[30px] items-center gap-1.5 rounded-t-[10px] bg-(--tint)/14 px-3 font-semibold">
        <FolderIcon className="size-3.5 text-(--tint)" />
        {name}
        <span className="font-normal text-fd-muted-foreground">{tableNames.length}</span>
      </p>
    </div>
  );
}

/** A sticky note, in the paper of the landing page's canvas note. */
function StickyNote({ text, left, top, width }: ExampleNote) {
  return (
    <p
      className="absolute rounded-md border border-(--tint)/40 bg-[color-mix(in_oklab,var(--tint)_18%,var(--color-fd-card))] p-3 text-[14px] leading-snug shadow-sm"
      style={{ left, top, width, ...tintStyle("slate") }}
    >
      {text}
    </p>
  );
}

/** What the diagram shows, for those who do not see it. */
function diagramLabel({ tables, relationships, groups = [], notes = [] }: SearchPageExample) {
  const tableNames = tables.map((table) => table.name).join(", ");
  const references = relationships.map(({ from, to }) => `${from} points to ${to}`).join(", ");
  return [
    `ER diagram of ${tableNames}: ${references}.`,
    ...groups.map(({ name, tableNames }) => `The group ${name} has ${tableNames.join(" and ")}.`),
    ...notes.map(({ text }) => `A note says: ${text}.`),
  ].join(" ");
}

/** What the app draws for the example: its tables on the canvas grid and the lines between them. */
export function ExampleDiagram(example: SearchPageExample) {
  const { tables, relationships, groups = [], notes = [] } = example;
  return (
    <div
      role="img"
      aria-label={diagramLabel(example)}
      className="relative flex flex-1 items-center justify-center overflow-hidden py-4"
    >
      <TintedGrid />
      <div
        aria-hidden="true"
        className={`relative ${boardScaleClassName}`}
        style={{
          width: `calc(var(--board-scale) * ${exampleBoard.width}px)`,
          height: `calc(var(--board-scale) * ${exampleBoard.height}px)`,
        }}
      >
        <div
          className="absolute top-0 left-0 origin-top-left scale-(--board-scale)"
          style={exampleBoard}
        >
          {groups.map((group) => (
            <GroupRegion key={group.name} {...group} />
          ))}
          <svg
            className="absolute inset-0"
            viewBox={`0 0 ${exampleBoard.width} ${exampleBoard.height}`}
            fill="none"
            {...exampleBoard}
          >
            {relationships.map((relationship) => {
              const { path, color } = relationshipLine(relationship, tables);
              return (
                <path
                  key={relationship.from}
                  d={path}
                  stroke={`var(--table-${color})`}
                  strokeWidth="1.5"
                />
              );
            })}
          </svg>
          {tables.map(({ name, color, columns, left, top, width }) => (
            <SchemaTableCard
              key={name}
              tableName={name}
              color={color}
              columns={columns}
              className="absolute"
              style={{ left, top, width }}
            />
          ))}
          {notes.map((note) => (
            <StickyNote key={note.text} {...note} />
          ))}
        </div>
      </div>
    </div>
  );
}
