// What the preview's canvas tells a layer that is drawn over it from outside (the discussion badges).
import type { CanvasTableStops } from "#lib/features/canvas-ui/canvas-table-keys.ts";
import type { PlacedSelection } from "#lib/features/presence/selected-place.ts";

import type { Rectangle } from "./canvas/table-geometry.ts";

export type PreviewCanvasView = {
  /** What shows the view, null before it is on the page. */
  container: HTMLElement | null;
  zoom: number;
  /** What shows, in diagram units. */
  viewRectangle: Rectangle;
  /** Whether tables are drawn with columns' names at this level of detail. */
  areColumnNamesDrawn: boolean;
  tables: readonly {
    id: string;
    name: string;
    isCollapsed: boolean;
    isDimmed: boolean;
    box: Rectangle;
  }[];
  groups: readonly { id: string; name: string; box: Rectangle }[];
  /** What other people have selected, with their names beside it. */
  placedSelections: readonly PlacedSelection[];
  tableStops: CanvasTableStops;
  focusTable: (tableId: string) => void;
  centerOn: (diagramX: number, diagramY: number) => void;
  /** Zooms so that the view is this box, which has its proportions. */
  showArea: (area: Rectangle) => void;
};
