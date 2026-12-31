// View > Threads and its entry in the command palette (DS-12.5), which open and close the Threads tab.
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { canvasThreadCommandMessages } from "#lib/i18n/canvas-thread-command-messages.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

type LayoutWithTabs = Pick<
  LayoutState,
  "isRightPanelOpen" | "rightPanelTab" | "setRightPanelOpen" | "showRightPanelTab"
>;

export function threadsTabCommand(layout: LayoutWithTabs, isOffered: () => boolean): EditorCommand {
  const isShown = () => layout.isRightPanelOpen && layout.rightPanelTab === "threads";
  return {
    id: "view.threads",
    label: canvasThreadCommandMessages.threads,
    isAvailable: isOffered,
    isChecked: isShown,
    closesMenu: true,
    run: () => {
      if (isShown()) {
        layout.setRightPanelOpen(false);
      } else {
        layout.showRightPanelTab("threads");
      }
    },
  };
}
