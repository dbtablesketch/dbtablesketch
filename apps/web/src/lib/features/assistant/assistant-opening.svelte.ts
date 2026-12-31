// What opens the AI tab of the right panel (AI-01.7), also with one of the quick actions (AI-02), for the
// editor and the design preview.
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

import type { FindingPlace } from "./assistant-chat.ts";
import type { ChosenQuickAction, QuickActionDiagram, QuickActionId } from "./quick-actions.ts";

export type AssistantLayout = Pick<
  LayoutState,
  "isRightPanelOpen" | "rightPanelTab" | "setRightPanelOpen" | "showRightPanelTab"
>;

export class AssistantOpening {
  /** Whether the panel takes the focus as soon as it is there. */
  isFocusWanted = $state(false);

  /** The quick action that waits for the panel, and for the consent (AI-02.2). */
  waitingAction = $state.raw<ChosenQuickAction | null>(null);

  /** The finding whose card opens as soon as it is there (AI-04.2). */
  askedFinding = $state.raw<FindingPlace | null>(null);

  readonly diagram: QuickActionDiagram;
  readonly #layout: AssistantLayout;

  constructor(layout: AssistantLayout, diagram: QuickActionDiagram) {
    this.#layout = layout;
    this.diagram = diagram;
  }

  get isTabShown(): boolean {
    return this.#layout.isRightPanelOpen && this.#layout.rightPanelTab === "assistant";
  }

  /** Opens the tab to ask something at once. */
  ask(): void {
    this.waitingAction = null;
    this.isFocusWanted = true;
    this.#layout.showRightPanelTab("assistant");
  }

  /** Opens the tab, which then does this once, about the tables that are selected now. */
  choose(id: QuickActionId): void {
    const tableIds = [...this.diagram.selectedTableIds()];
    this.ask();
    this.waitingAction = { id, tableIds };
  }

  /** Opens the tab with the card of this finding, as its badge on the canvas does. */
  showFinding(place: FindingPlace): void {
    this.askedFinding = place;
    this.#layout.showRightPanelTab("assistant");
  }

  /** The tab is gone: whoever opens it again did not choose what waited in it. */
  noteTabGone(): void {
    this.waitingAction = null;
    this.askedFinding = null;
  }

  toggleTab(): void {
    if (this.isTabShown) {
      this.#layout.setRightPanelOpen(false);
    } else {
      this.#layout.showRightPanelTab("assistant");
    }
  }
}
