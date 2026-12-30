// The design preview's AI tab, only where the build has the assistant's panel: the build's constants are
// read here, as in load-preview-discussions.ts, so the static build has none of it (AI-01.4).
import type { PreviewAssistantPorts } from "./preview-assistant-chat.svelte.ts";

function createAccess(viewName: string, ports: PreviewAssistantPorts) {
  /** One chat for the page, which stays while another tab is open. */
  const loaded = Promise.all([
    import("./preview-assistant-chat.svelte.ts"),
    import("./preview-assistant-tab.svelte"),
  ]).then(([{ PreviewAssistantChat }, { default: PreviewAssistantTab }]) => ({
    PreviewAssistantTab,
    chat: new PreviewAssistantChat(viewName, ports),
  }));
  return { label: "AI", loadTab: () => loaded };
}

export const createPreviewAssistantAccess =
  __APP_MODE__ === "server" || import.meta.env.DEV ? createAccess : undefined;
