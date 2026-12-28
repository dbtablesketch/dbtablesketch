// View > Show other cursors (RT-02.9): the others' pointers on the canvas and their cursors in the code.
// Only an editor with other people has it.
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

import { presenceMessages } from "./presence-messages.ts";

export function otherCursorsCommand(
  layout: Pick<LayoutState, "areOtherCursorsShown" | "toggleOtherCursors">,
): EditorCommand {
  return {
    id: "view.otherCursors",
    label: presenceMessages.showOtherCursors,
    isChecked: () => layout.areOtherCursorsShown,
    run: () => layout.toggleOtherCursors(),
  };
}
