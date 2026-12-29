import { KeyRoundIcon, LinkIcon, Table2Icon } from "lucide-react";
import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

import { type TableColor, tintStyle } from "./table-tint";

export type SchemaColumn = {
  name: string;
  type: string;
  /** A primary key gets a teal key, a foreign key a blue link. */
  key?: "primary" | "foreign";
  /** Marked as just changed, in the design demo. */
  isChanged?: boolean;
};

type SchemaTableCardProps = {
  tableName: string;
  columns: SchemaColumn[];
  /** The table's color, on top of it and in its header. */
  color?: TableColor;
  /** Drawn as the table being edited: a blue outline with resize handles. */
  isSelected?: boolean;
  /** The color of the types, muted without one. */
  typeClassName?: string;
  className?: string;
  /** Where the card sits on a diagram board. */
  style?: CSSProperties;
};

/** Row height in the hero diagram's coordinates; the relationship lines are drawn to match. */
export const schemaRowHeight = 28;
export const schemaHeaderHeight = 36;

/** A database table as the editor draws it: its color on top, a header with the name, then one row per column. */
export function SchemaTableCard({
  tableName,
  columns,
  color = "blue",
  isSelected = false,
  typeClassName = "text-fd-muted-foreground",
  className,
  style,
}: SchemaTableCardProps) {
  return (
    <div
      style={{ ...tintStyle(color), ...style }}
      className={cn(
        "relative overflow-visible rounded-xl border bg-fd-card font-mono text-[12px] shadow-md",
        isSelected && "border-blueprint ring-2 ring-blueprint/30",
        className,
      )}
    >
      <div
        className="relative flex items-center gap-2 overflow-hidden rounded-t-[11px] border-b bg-(--tint)/8 px-3"
        style={{ height: schemaHeaderHeight }}
      >
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-(--tint)/70" />
        <Table2Icon aria-hidden="true" className="size-3.5 text-(--tint)" />
        <span className="font-semibold text-fd-foreground">{tableName}</span>
      </div>
      <ul>
        {columns.map((column, index) => (
          <li
            key={column.name}
            className={cn(
              "flex items-center gap-2 px-3",
              index % 2 === 1 && "bg-row-alternate",
              column.isChanged && "bg-blueprint-soft",
              index === columns.length - 1 && "rounded-b-[11px]",
            )}
            style={{ height: schemaRowHeight }}
          >
            <span className="flex w-3.5 justify-center">
              {column.key === "primary" && (
                <KeyRoundIcon aria-label="primary key" className="size-3 text-key" />
              )}
              {column.key === "foreign" && (
                <LinkIcon aria-label="foreign key" className="size-3 text-blueprint" />
              )}
            </span>
            <span className="text-fd-foreground">{column.name}</span>
            <span className={cn("ml-auto", typeClassName)}>{column.type}</span>
          </li>
        ))}
      </ul>
      {isSelected && (
        <>
          {["-left-1 -top-1", "-right-1 -top-1", "-left-1 -bottom-1", "-right-1 -bottom-1"].map(
            (corner) => (
              <span
                key={corner}
                aria-hidden="true"
                className={cn(
                  "absolute size-2 rounded-[2px] border border-blueprint bg-fd-card",
                  corner,
                )}
              />
            ),
          )}
        </>
      )}
    </div>
  );
}
