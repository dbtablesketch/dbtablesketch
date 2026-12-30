// The design preview's AI tab and what opens it, only where the build has the assistant's panel: the
// build's constants are read here, as in load-preview-discussions.ts, so the static build has none of it
// (AI-01.4).
import { createAssistantCommands } from "#lib/features/assistant/assistant-commands.ts";
import {
  AssistantOpening,
  type AssistantLayout,
} from "#lib/features/assistant/assistant-opening.svelte.ts";
import { assistantCommandMessages } from "#lib/i18n/assistant-command-messages.ts";

import type { PreviewAssistantPorts } from "./preview-assistant-chat.svelte.ts";

function createAccess(viewName: string, layout: AssistantLayout, ports: PreviewAssistantPorts) {
  const opening = new AssistantOpening(layout);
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
    loadTab: () => loaded,
    commands: createAssistantCommands(opening, () => true),
  };
}

export const createPreviewAssistantAccess =
  __APP_MODE__ === "server" || import.meta.env.MODE === "development" ? createAccess : undefined;
