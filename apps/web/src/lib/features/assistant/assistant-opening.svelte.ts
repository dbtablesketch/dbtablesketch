// What opens the AI tab of the right panel (AI-01.7), for the editor and the design preview.
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

export type AssistantLayout = Pick<
  LayoutState,
  "isRightPanelOpen" | "rightPanelTab" | "setRightPanelOpen" | "showRightPanelTab"
>;

export class AssistantOpening {
  /** Whether the panel takes the focus as soon as it is there. */
  isFocusWanted = $state(false);

  readonly #layout: AssistantLayout;

  constructor(layout: AssistantLayout) {
    this.#layout = layout;
  }

  get isTabShown(): boolean {
    return this.#layout.isRightPanelOpen && this.#layout.rightPanelTab === "assistant";
  }

  /** Opens the tab to ask something at once. */
  ask(): void {
    this.isFocusWanted = true;
    this.#layout.showRightPanelTab("assistant");
  }

  toggleTab(): void {
    if (this.isTabShown) {
      this.#layout.setRightPanelOpen(false);
    } else {
      this.#layout.showRightPanelTab("assistant");
    }
  }
}
