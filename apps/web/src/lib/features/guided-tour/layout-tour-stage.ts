// What the guided tour opens in an editor for a step (NV-10.4), and how it was before. The design
// preview and the real editor have the same panels and views (LayoutState); what differs is how each
// selects a table and brings a relationship into view.
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

import type { TourStage } from "./tour-stage.ts";
import type { TourView } from "./tour-steps.ts";

/** Something an editor shows for a step. */
export type ShownForStep = {
  /** Once the control is where it stays; missing when it is there at once. */
  ready?: Promise<void>;
  putBack: () => void;
};

export type TourEditor = {
  layout: LayoutState;
  /** Selects a table for the Inspector. */
  inspectTable: () => ShownForStep;
  /** Moves the canvas to a relationship; missing where one is in view anyway. */
  showRelationship?: () => ShownForStep;
};

/** Below these widths the left and the right panel lie over the canvas (left-panel, right-panel). */
const leftPanelRoom = "(min-width: 768px)";
const rightPanelRoom = "(min-width: 1024px)";

/** Notes the panels and the view, and gives back what sets them so again. */
function keepLayout(layout: LayoutState): () => void {
  const { view, leftPanelTab, isLeftPanelOpen, rightPanelTab, isRightPanelOpen } = layout;
  return () => {
    Object.assign(layout, { view, leftPanelTab, isLeftPanelOpen, rightPanelTab, isRightPanelOpen });
  };
}

function closePanelsOverCanvas(layout: LayoutState) {
  if (!matchMedia(leftPanelRoom).matches) {
    layout.isLeftPanelOpen = false;
  }
  if (!matchMedia(rightPanelRoom).matches) {
    layout.isRightPanelOpen = false;
  }
}

export function createTourStage({ layout, inspectTable, showRelationship }: TourEditor): TourStage {
  let putEditorBack: (() => void) | null = null;

  const shows: Record<TourView, () => ShownForStep | undefined> = {
    tables: () => {
      layout.showLeftPanelTab("tables");
      return undefined;
    },
    canvas: () => {
      layout.setView("canvas");
      return undefined;
    },
    relationship: () => {
      layout.setView("canvas");
      return showRelationship?.();
    },
    inspector: () => {
      const shown = inspectTable();
      layout.showLeftPanelTab("inspector");
      return shown;
    },
    code: () => {
      if (!matchMedia(rightPanelRoom).matches) {
        layout.isLeftPanelOpen = false;
      }
      layout.setView(layout.isSplitOffered ? "split" : "code");
      return undefined;
    },
    issues: () => {
      layout.showRightPanelTab("issues");
      return undefined;
    },
  };

  return {
    async show(view) {
      const putLayoutBack = keepLayout(layout);
      closePanelsOverCanvas(layout);
      const shown = shows[view]();
      putEditorBack = () => {
        putLayoutBack();
        shown?.putBack();
      };
      await shown?.ready;
    },
    restore() {
      putEditorBack?.();
      putEditorBack = null;
    },
  };
}
