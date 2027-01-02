// The design preview's AI tab and what opens it, only where the build has the assistant's panel: the
// build's constants are read here, as in load-preview-discussions.ts, so the static build has none of it
// (AI-01.4).
import { createAssistantCommands } from "#lib/features/assistant/assistant-commands.ts";
import { createOwnKeyCommand } from "#lib/features/assistant/own-key-command.ts";
import {
  AssistantOpening,
  type AssistantLayout,
} from "#lib/features/assistant/assistant-opening.svelte.ts";
import { assistantCommandMessages } from "#lib/i18n/assistant-command-messages.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";
import type { PreviewAssistantPorts } from "./preview-assistant-chat.svelte.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

function createAccess(
  viewName: string,
  editor: AssistantLayout & Pick<EditorPreviewState, "selectedTableIds">,
  ports: PreviewAssistantPorts & { diagram: Pick<PreviewDiagram, "tables"> },
) {
  const opening = new AssistantOpening(editor, {
    // How the panel looks on an empty diagram, beside the sample.
    tableCount: () => (viewName === "assistant-no-tables" ? 0 : ports.diagram.tables.length),
    selectedTableIds: () => editor.selectedTableIds,
  });
  /** One chat for the page, which stays while another tab is open. */
  const loaded = Promise.all([
    import("./preview-assistant-chat.svelte.ts"),
    import("./preview-assistant-tab.svelte"),
  ]).then(([{ PreviewAssistantChat }, { default: PreviewAssistantTab }]) => ({
    PreviewAssistantTab,
    chat: new PreviewAssistantChat(viewName, ports),
    opening,
  }));
  return {
    label: assistantCommandMessages.tab,
    opening,
    loadTab: () => loaded,
    commands: createAssistantCommands(opening, () => true),
  };
}

export const createPreviewAssistantAccess =
  __APP_MODE__ === "server" || import.meta.env.MODE === "development" ? createAccess : undefined;

/** The AI menu's Use your own AI key without an assistant (AI-13.6), in the same builds. */
export const createPreviewOwnKeyCommand =
  __APP_MODE__ === "server" || import.meta.env.MODE === "development"
    ? createOwnKeyCommand
    : undefined;
