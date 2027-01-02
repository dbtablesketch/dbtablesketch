// The guided tour's stage on the real editor (NV-10.4): the steps about a table and a relationship take
// theirs from the Online shop by name, since the canvas builds only what is in view.
import { tick } from "svelte";

import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import { createTourStage } from "./layout-tour-stage.ts";
import type { TourStage } from "./tour-stage.ts";

type OpenEditor = {
  layout: LayoutState;
  selection: SelectionState;
  viewport: ViewportState;
  index: DiagramIndex;
};

const inspectedTableName = "orders";
/** An order belongs to a customer: the two stand side by side with their line between them. */
const linkedTableNames: readonly string[] = ["customers", "orders"];

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** The canvas hears its size after the first frame with another view or panel. */
async function canvasHasItsSize(): Promise<void> {
  await tick();
  await nextFrame();
  await nextFrame();
}

export function createEditorTourStage({
  layout,
  selection,
  viewport,
  index,
}: OpenEditor): TourStage {
  /**
   * Where the canvas was before the tour moved it; null while the tour has not. Not the area it showed,
   * which comes back at another zoom once the canvas has another size.
   */
  let viewBefore: ReturnType<ViewportState["viewToKeep"]> | null = null;
  let latestMove = 0;

  /** Moves the canvas once it has its size, unless a later move was asked for by then. */
  async function moveCanvas(move: () => void): Promise<void> {
    const thisMove = ++latestMove;
    await canvasHasItsSize();
    if (thisMove === latestMove) {
      move();
    }
  }

  return createTourStage({
    layout,

    inspectTable() {
      const { selectedIds, selectedColumnId, selectedRelationshipId } = selection;
      const table = index.tables.find(({ name }) => name === inspectedTableName) ?? index.tables[0];
      selection.select(table?.id ?? null);
      return {
        putBack() {
          if (selectedRelationshipId !== null) {
            selection.selectRelationship(selectedRelationshipId);
            return;
          }
          // Somebody may have deleted one of them during the step.
          const remainingIds = selectedIds.filter((id) => index.get(id) !== undefined);
          const [onlyId] = remainingIds;
          if (remainingIds.length === 1 && onlyId !== undefined) {
            selection.selectColumn(onlyId, selectedColumnId);
          } else {
            selection.selectMany(remainingIds);
          }
        },
      };
    },

    showRelationship() {
      return {
        ready: moveCanvas(() => {
          const linkedTableIds = index.tables
            .filter(({ name }) => linkedTableNames.includes(name))
            .map(({ id }) => id);
          // At once: the bubble waits for it, and a glide would only keep it waiting.
          if (linkedTableIds.length > 0) {
            viewBefore = viewport.viewToKeep();
            viewport.fitTo(index.boundsOf(linkedTableIds), true);
          }
        }),
        putBack() {
          // At once, with no wait for the canvas's size: the next step may take the canvas away.
          latestMove += 1;
          if (viewBefore !== null) {
            viewport.showView(viewBefore);
            viewBefore = null;
          }
        },
      };
    },
  });
}
