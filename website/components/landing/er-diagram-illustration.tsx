import { ChevronsUpDownIcon, CodeIcon, MousePointer2Icon } from "lucide-react";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import { DbmlLine } from "./dbml-line";
import { schemaHeaderHeight, schemaRowHeight, SchemaTableCard } from "./schema-table-card";
import { TintedGrid, tintStyle } from "./table-tint";

/**
 * The diagram is laid out on a 560 by 420 board and scaled to fit: 0.4 below 320px, 0.5 on phones, 0.65 from 400px,
 * 0.85 from 640px, full size from 768px, 0.85 again beside the text from 1024px and full size from
 * 1280px. The canvas around it is as wide as the window.
 */
const boardWidth = 560;
const boardHeight = 420;

const usersTable = { left: 20, top: 24, width: 196 };
const diagramsTable = { left: 334, top: 24, width: 206 };
const tablesTable = { left: 20, top: 242, width: 216 };
const codeWindow = { left: 284, top: 236, width: 256 };

/** The vertical middle of a column's row on the board. */
function rowMiddle(tableTop: number, rowIndex: number): number {
  return tableTop + schemaHeaderHeight + rowIndex * schemaRowHeight + schemaRowHeight / 2;
}

/** Crow's foot ("many") where a line enters a table at (x, y) from the given side. */
function crowsFootPath(x: number, y: number, fromSide: "left" | "right"): string {
  const direction = fromSide === "right" ? 1 : -1;
  const spread = 10 * direction;
  return `M${x + spread} ${y} L${x} ${y - 6} M${x + spread} ${y} L${x} ${y + 6} M${x + spread} ${y} L${x} ${y}`;
}

/** A single bar ("one") across a line at (x, y). */
function oneMarkPath(x: number, y: number, isVertical = false): string {
  return isVertical ? `M${x - 6} ${y} H${x + 6}` : `M${x} ${y - 6} V${y + 6}`;
}

/** The whole schema as code mode writes it. */
const schemaCode = [
  "Table users {",
  "  id uuid [pk]",
  "  email varchar [unique]",
  "  name varchar",
  "  created_at timestamp",
  "}",
  "",
  "Table diagrams {",
  "  id uuid [pk]",
  "  owner_id uuid",
  "  title varchar",
  "  updated_at timestamp",
  "}",
  "",
  "Table tables {",
  "  id uuid [pk]",
  "  diagram_id uuid",
  "  name varchar",
  "  position point",
  "}",
  "",
  "Ref: diagrams.owner_id > users.id",
  "Ref: tables.diagram_id > diagrams.id",
];

/** Where the selected table's code starts, and its foreign key, which the canvas has a line for. */
const selectedTableLine = schemaCode.indexOf("Table tables {");
const selectedKeyLine = schemaCode.indexOf("  diagram_id uuid");
const codeWindowLineHeight = 19;

/** What the picture shows, named as the app's own switch names it. */
export type EditorView = "canvas" | "code" | "split";

/** A layer that fades in where the one before it was. */
const layerClassName = "motion-safe:transition-opacity motion-safe:duration-300";
const hiddenLayerClassName = "invisible opacity-0";

/**
 * The schema's code in a window over the canvas, since a diagram is both. It opens at the selected
 * table, and the rest is there to scroll to.
 */
function CodeWindow({ isShown }: { isShown: boolean }) {
  const scrollArea = useRef<HTMLPreElement>(null);
  useEffect(() => {
    scrollArea.current?.scrollTo({ top: selectedTableLine * codeWindowLineHeight });
  }, []);
  return (
    <div
      className={cn(
        "absolute overflow-hidden rounded-xl border bg-fd-card shadow-xl",
        layerClassName,
        !isShown && hiddenLayerClassName,
      )}
      style={{ ...codeWindow, ...tintStyle("blue") }}
    >
      <p className="flex items-center gap-2 border-b bg-(--tint)/8 px-3 py-2 font-mono text-[11px] font-medium">
        <CodeIcon aria-hidden="true" className="size-3.5 text-(--tint)" />
        schema.dbml
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-fd-muted-foreground">
          {schemaCode.length} lines
          <ChevronsUpDownIcon aria-hidden="true" className="size-3" />
        </span>
      </p>
      <pre
        ref={scrollArea}
        data-hero-code="window"
        tabIndex={0}
        role="region"
        aria-label="The schema's code beside the canvas"
        className="h-[134px] overflow-y-auto py-2.5 font-mono text-[11.5px] [scrollbar-color:var(--color-fd-border)_transparent] [scrollbar-width:thin]"
        style={{ lineHeight: `${codeWindowLineHeight}px` }}
      >
        {schemaCode.map((line, index) => (
          <span
            key={index}
            className={cn(
              "block border-l-2 border-transparent px-3",
              index === selectedKeyLine && "border-blueprint bg-row-alternate",
            )}
          >
            <DbmlLine text={line} />
            {"\n"}
          </span>
        ))}
      </pre>
    </div>
  );
}

/** A note on the canvas, in the code's place while the canvas is alone. */
function CanvasNote({ isShown }: { isShown: boolean }) {
  return (
    <p
      className={cn(
        "absolute rounded-md border border-(--tint)/40 bg-[color-mix(in_oklab,var(--tint)_18%,var(--color-fd-card))] p-4 text-[13px] leading-5 shadow-lg",
        layerClassName,
        !isShown && hiddenLayerClassName,
      )}
      style={{ left: 330, top: 262, width: 190, ...tintStyle("slate") }}
    >
      <span className="mb-1 block font-semibold">Remember</span>A diagram belongs to one user and
      has many tables.
    </p>
  );
}

/**
 * Code mode: the same schema alone, with line numbers. It is not scaled down with the board, so it
 * stays readable on phones, where the rest of it is there to scroll to.
 */
function CodeView({ isShown }: { isShown: boolean }) {
  return (
    <div
      className={cn(
        "absolute inset-0 bg-fd-background",
        layerClassName,
        !isShown && hiddenLayerClassName,
      )}
    >
      <pre
        data-hero-code="whole"
        tabIndex={0}
        role="region"
        aria-label="The schema's code"
        className="h-full overflow-y-auto pt-3 pb-10 font-mono text-[11px] leading-4 [scrollbar-color:var(--color-fd-border)_transparent] [scrollbar-width:thin] max-lg:[mask-image:linear-gradient(black_calc(100%-2.5rem),transparent)] lg:pb-3 lg:text-[12px] lg:leading-[17px]"
      >
        {schemaCode.map((line, index) => (
          <span key={index} className="flex">
            <span
              aria-hidden="true"
              className="w-10 shrink-0 pr-3 text-right text-fd-muted-foreground select-none sm:w-12 sm:pr-4"
            >
              {index + 1}
            </span>
            <span>
              <DbmlLine text={line} />
              {"\n"}
            </span>
          </span>
        ))}
      </pre>
    </div>
  );
}

/**
 * A small schema as the editor will draw it: three tables on the canvas grid, joined by
 * relationship lines with crow's feet, each in the color of the table it points to, one selected, and that table's code beside it, or the schema
 * as code alone. The drawing is decorative; its
 * code says the same in words.
 */
export function ErDiagramIllustration({ view }: { view: EditorView }) {
  const usersIdY = rowMiddle(usersTable.top, 0);
  const ownerIdY = rowMiddle(diagramsTable.top, 1);
  const usersRight = usersTable.left + usersTable.width;
  const diagramsBottomX = diagramsTable.left + diagramsTable.width / 2;
  const diagramsBottomY = diagramsTable.top + schemaHeaderHeight + 4 * schemaRowHeight;
  const diagramIdY = rowMiddle(tablesTable.top, 1);
  const tablesRight = tablesTable.left + tablesTable.width;
  // Where the lines turn: between the two upper tables, then above and beside the code.
  const lineTurnX = (usersRight + diagramsTable.left) / 2;
  const secondTurnX = (tablesRight + codeWindow.left) / 2;
  const secondTurnY = (diagramsBottomY + codeWindow.top) / 2 + 4;

  return (
    <div
      className="relative overflow-hidden rounded-b-[15px] bg-fd-background"
      style={tintStyle("blue")}
    >
      <TintedGrid />
      <div className="relative mx-auto h-[210px] w-[280px] max-[319px]:h-[168px] max-[319px]:w-[224px] min-[400px]:h-[273px] min-[400px]:w-[364px] sm:h-[357px] sm:w-[476px] md:h-[420px] md:w-[560px] lg:h-[357px] lg:w-[476px] xl:h-[420px] xl:w-[560px]">
        <div
          className="absolute top-0 left-0 origin-top-left scale-[0.5] max-[319px]:scale-[0.4] min-[400px]:scale-[0.65] sm:scale-[0.85] md:scale-100 lg:scale-[0.85] xl:scale-100"
          style={{ width: boardWidth, height: boardHeight }}
        >
          <div aria-hidden="true">
            <svg
              className="absolute inset-0"
              width={boardWidth}
              height={boardHeight}
              viewBox={`0 0 ${boardWidth} ${boardHeight}`}
              fill="none"
            >
              <path
                className="relationship-line"
                d={`M${usersRight} ${usersIdY} H${lineTurnX - 12} Q${lineTurnX} ${usersIdY} ${lineTurnX} ${usersIdY + 12} V${ownerIdY - 12} Q${lineTurnX} ${ownerIdY} ${lineTurnX + 12} ${ownerIdY} H${diagramsTable.left}`}
                stroke="var(--table-blue)"
                strokeWidth="1.5"
              />
              <path
                d={oneMarkPath(usersRight + 8, usersIdY)}
                stroke="var(--table-blue)"
                strokeWidth="1.5"
              />
              <path
                d={crowsFootPath(diagramsTable.left, ownerIdY, "left")}
                stroke="var(--table-blue)"
                strokeWidth="1.5"
              />
              <path
                className="relationship-line"
                d={`M${diagramsBottomX} ${diagramsBottomY} V${secondTurnY - 12} Q${diagramsBottomX} ${secondTurnY} ${diagramsBottomX - 12} ${secondTurnY} H${secondTurnX + 12} Q${secondTurnX} ${secondTurnY} ${secondTurnX} ${secondTurnY + 12} V${diagramIdY - 12} Q${secondTurnX} ${diagramIdY} ${secondTurnX - 12} ${diagramIdY} H${tablesRight}`}
                stroke="var(--table-teal)"
                strokeWidth="1.5"
              />
              <path
                d={oneMarkPath(diagramsBottomX, diagramsBottomY + 8, true)}
                stroke="var(--table-teal)"
                strokeWidth="1.5"
              />
              <path
                d={crowsFootPath(tablesRight, diagramIdY, "right")}
                stroke="var(--table-teal)"
                strokeWidth="1.5"
              />
            </svg>

            <SchemaTableCard
              tableName="users"
              className="absolute"
              style={usersTable}
              columns={[
                { name: "id", type: "uuid", key: "primary" },
                { name: "email", type: "varchar" },
                { name: "name", type: "varchar" },
                { name: "created_at", type: "timestamp" },
              ]}
            />
            <SchemaTableCard
              tableName="diagrams"
              color="teal"
              className="absolute"
              style={diagramsTable}
              columns={[
                { name: "id", type: "uuid", key: "primary" },
                { name: "owner_id", type: "uuid", key: "foreign" },
                { name: "title", type: "varchar" },
                { name: "updated_at", type: "timestamp" },
              ]}
            />
            <SchemaTableCard
              tableName="tables"
              color="blue"
              isSelected
              className="absolute"
              style={tablesTable}
              columns={[
                { name: "id", type: "uuid", key: "primary" },
                { name: "diagram_id", type: "uuid", key: "foreign" },
                { name: "name", type: "varchar" },
                { name: "position", type: "point" },
              ]}
            />
            <CanvasNote isShown={view === "canvas"} />
            <MousePointer2Icon
              className="absolute size-5 fill-fd-foreground text-fd-background"
              style={{ left: tablesRight - 30, top: tablesTable.top + 22 }}
            />
          </div>
          <CodeWindow isShown={view === "split"} />
        </div>
      </div>
      <CodeView isShown={view === "code"} />
    </div>
  );
}
