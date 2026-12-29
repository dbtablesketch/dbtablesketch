// Whether a page may offer tools at all (MC-08.7): the person's switch in Preferences, and on a
// server the admin's `api_open`. Both are asked before anything of the tools is loaded.
import { isServerMode } from "#lib/app-info.ts";

import type { AgentPage } from "./agent-tool.ts";
import { agentToolsPreference } from "./agent-tools-preference.svelte.ts";

let serverAnswer: Promise<boolean> | null = null;

/** Whether the admin lets programs at the diagrams, asked once for each load of the app. */
function isAllowedByServer(): Promise<boolean> {
  serverAnswer ??= readIsApiOpen().catch((error: unknown) => {
    // The next page asks again.
    serverAnswer = null;
    throw error;
  });
  return serverAnswer;
}

async function readIsApiOpen(): Promise<boolean> {
  const [{ AuthClient }, { messages }] = await Promise.all([
    import("#lib/server-api/auth-client.ts"),
    import("#lib/i18n/en.ts"),
  ]);
  return (await new AuthClient(messages.accountPages).publicInstance()).isApiOpen;
}

/** Loads the tools and offers them, until the returned function is called. */
function startTools(page: AgentPage): () => void {
  let hasEnded = false;
  let endTools: (() => void) | undefined;
  const start = async () => {
    if (isServerMode && !(await isAllowedByServer())) {
      return;
    }
    if (hasEnded) {
      return;
    }
    const { openAgentTools } = await import("./agent-tools-state.svelte.ts");
    if (!hasEnded) {
      endTools = openAgentTools(page);
    }
  };
  // Nobody at the page asked for tools, so without a network it just has none (MC-08.6).
  start().catch(() => undefined);
  return () => {
    hasEnded = true;
    endTools?.();
  };
}

/** Offers the page's tools while the switch is on, until the returned function is called. */
export function offerWhileAllowed(page: AgentPage): () => void {
  const stopFollowingTabs = agentToolsPreference.followOtherTabs();
  const stopFollowingSwitch = $effect.root(() => {
    $effect(() => (agentToolsPreference.isOn ? startTools(page) : undefined));
  });
  return () => {
    stopFollowingTabs();
    stopFollowingSwitch();
  };
}
