// The command of the Thread tool, for its key, the command palette and the toolbar (DS-11.1). Nothing
// knows it while the person may not start threads (DS-11.4).
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { canvasThreadCommandMessages } from "#lib/i18n/canvas-thread-command-messages.ts";

import type { ThreadTool } from "./thread-tool.svelte.ts";

export const threadToolShortcut = "C";

export const threadToolCommand = (threadTool: ThreadTool): EditorCommand => ({
  id: "canvas.threadTool",
  label: canvasThreadCommandMessages.thread,
  shortcut: threadToolShortcut,
  isOffered: () => threadTool.canPlace,
  isChecked: () => threadTool.isChosen,
  run: () => void threadTool.choose(),
});
