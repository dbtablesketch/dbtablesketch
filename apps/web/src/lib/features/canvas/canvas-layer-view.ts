// What the canvas tells a layer that is drawn over its objects from outside (the discussion badges).
import type { Detail } from "@dbtablesketch/core-protocol";

import type { CanvasNode } from "./flow-elements.ts";

export type CanvasLayerView = {
  /** Rounded, so it stays the same while the canvas is panned. */
  readonly zoom: number;
  /** What shows, in diagram units. */
  readonly viewRectangle: { x: number; y: number; width: number; height: number };
  readonly detail: Detail;
  /** What is drawn in and near the view, which also follows a drag. */
  readonly nodes: readonly CanvasNode[];
  /** Whether Space is held, with which a press pans and does nothing else. */
  readonly isSpaceHeld: boolean;
  readonly container: HTMLElement | null;
};
