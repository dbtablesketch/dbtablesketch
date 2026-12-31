// The commands of the canvas threads in the View menu and the command palette: Threads, which opens and
// closes their tab (DS-12.5), and Show threads, the switch of their pins (DS-13.5).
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

type LayoutWithPins = Pick<LayoutState, "areThreadsShown" | "setThreadsShown">;

export const threadPinsCommand = (
  layout: LayoutWithPins,
  isOffered: () => boolean,
): EditorCommand => ({
  id: "view.threadPins",
  label: canvasThreadCommandMessages.showThreads,
  isAvailable: isOffered,
  isChecked: () => layout.areThreadsShown,
  run: () => layout.setThreadsShown(!layout.areThreadsShown),
});
