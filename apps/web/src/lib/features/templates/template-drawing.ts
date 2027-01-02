// The small drawing on a template's card (TP-01.1), made from the template's own places and colors
// (D6 of the start-page-templates plan), never by hand. The document is not in the start page's
// first load, so the drawings are kept in `template-drawings.json`, written by
// `bun run build:template-drawings`; a test compares them with the documents.
import type { Diagram } from "@dbtablesketch/core-protocol";

import { tableColorName, type TableColorName } from "#lib/features/canvas/table-colors.ts";
import { columnRowHeight, tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";

/** All sizes are in diagram units, with the diagram's top left corner at 0, 0. */
export type TemplateDrawing = {
  width: number;
  height: number;
  /** A group's or a table's box, as "<color> <x> <y> <width> <height>". */
  groups: string[];
  tables: string[];
};

export type DrawnBox = {
  color: TableColorName;
  x: number;
  y: number;
  width: number;
  height: number;
};

function drawnBox(
  name: string,
  color: string | null,
  place: { x: number; y: number; width: number; height: number } | undefined,
): DrawnBox {
  const colorName = tableColorName(color);
  if (!place || !colorName) {
    throw new Error(`${name} has no place or no color of the palette`);
  }
  const { x, y, width, height } = place;
  return { color: colorName, x, y, width, height };
}

export function drawingOfDiagram({ schema, layout }: Diagram): TemplateDrawing {
  const groups = schema.groups.map((group) =>
    drawnBox(`group ${group.name}`, group.color, layout.groups[group.id]),
  );
  const tables = schema.tables.map((table) => {
    const place = layout.tables[table.id];
    const rowCount = place?.collapsed ? 0 : table.columns.length;
    const height = tableHeaderHeight + rowCount * columnRowHeight;
    return drawnBox(`table ${table.name}`, table.color, place && { ...place, height });
  });
  const boxes = [...groups, ...tables];
  const left = Math.min(...boxes.map(({ x }) => x));
  const top = Math.min(...boxes.map(({ y }) => y));
  const boxText = ({ color, x, y, width, height }: DrawnBox) =>
    [color, x - left, y - top, width, height].join(" ");
  return {
    width: Math.max(...boxes.map(({ x, width }) => x + width)) - left,
    height: Math.max(...boxes.map(({ y, height }) => y + height)) - top,
    groups: groups.map(boxText),
    tables: tables.map(boxText),
  };
}

/** Reads a box the drawing holds as text. */
export function readDrawnBox(boxText: string): DrawnBox {
  const [color, ...sizes] = boxText.split(" ");
  const [x = 0, y = 0, width = 0, height = 0] = sizes.map(Number);
  return { color: color as TableColorName, x, y, width, height };
}
