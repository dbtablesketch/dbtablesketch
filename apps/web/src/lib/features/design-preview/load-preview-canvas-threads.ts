// The design preview's canvas threads and what opens them, only where the build has discussions: the
// build's constants are read here, as in load-preview-discussions.ts, so the static build has none of it.
import MapPinIcon from "@lucide/svelte/icons/map-pin";
import MapPinPlusIcon from "@lucide/svelte/icons/map-pin-plus";

import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { threadCursor } from "#lib/features/canvas-threads/thread-cursor.ts";
import { canvasThreadCommandMessages } from "#lib/i18n/canvas-thread-command-messages.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

/** A button of the canvas that only an editor with canvas threads has. */
export type AddedCanvasButton = { label: string; Icon: typeof MapPinIcon };

const threadToolKey = "C";

function createAccess(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
  level: AccessLevel,
  isConnectingShown: boolean,
  /** Ends the choice of an object for a discussion, before one is chosen for a pin. */
  endOtherChoice: () => void,
) {
  /** One state for the page, which stays while another tab is open. */
  const loaded = Promise.all([
    import("./preview-canvas-thread-samples.ts").then(({ createPreviewCanvasThreads }) =>
      createPreviewCanvasThreads(diagram, level, isConnectingShown, { editor, endOtherChoice }),
    ),
    import("./preview-thread-pins.svelte"),
    import("./preview-thread-bubble.svelte"),
    import("./preview-threads-tab.svelte"),
  ]).then(
    ([threads, { default: ThreadPins }, { default: ThreadBubble }, { default: ThreadsTab }]) => ({
      threads,
      ThreadPins,
      ThreadBubble,
      ThreadsTab,
    }),
  );

  const canPlace = level !== "view";
  function chooseTool() {
    editor.tool = "thread";
    // A new pin has to be seen among the others (DS-13.5).
    editor.setThreadsShown(true);
  }
  const isTabShown = () => editor.isRightPanelOpen && editor.rightPanelTab === "threads";
  const { thread, threads, showThreads, unread } = canvasThreadCommandMessages;
  const commands: EditorCommand[] = [
    ...(canPlace
      ? [
          {
            id: "canvas.threadTool",
            label: thread,
            shortcut: threadToolKey,
            isChecked: () => editor.tool === "thread",
            run: chooseTool,
          } satisfies EditorCommand,
        ]
      : []),
    {
      id: "view.threadPins",
      label: showThreads,
      isChecked: () => editor.areThreadsShown,
      run: () => editor.setThreadsShown(!editor.areThreadsShown),
    },
    {
      id: "view.threads",
      label: threads,
      isChecked: isTabShown,
      closesMenu: true,
      run: () => {
        if (isTabShown()) {
          editor.setRightPanelOpen(false);
        } else {
          editor.showRightPanelTab("threads");
        }
      },
    },
  ];
  return {
    label: threads,
    unreadNote: unread,
    loaded,
    commands,
    chooseTool,
    /** With view the pins are seen and opened, and none is put (DS-11.4). */
    tool: canPlace
      ? {
          label: thread,
          title: `${thread} (${threadToolKey})`,
          Icon: MapPinPlusIcon,
          cursor: threadCursor,
        }
      : undefined,
    showSwitch: { label: showThreads, Icon: MapPinIcon } satisfies AddedCanvasButton,
  };
}

export const createPreviewCanvasThreadsAccess =
  __APP_MODE__ === "server" || import.meta.env.DEV ? createAccess : undefined;
