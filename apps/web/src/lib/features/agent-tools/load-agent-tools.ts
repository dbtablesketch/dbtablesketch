// Tools for an agent in the person's browser (MC-08, decision D35). This file is in the first load,
// so it holds the check whether the browser takes tools and nothing else: the tools, their texts and
// what knows the browser's API are loaded only where it does (MC-08.6).
import { onMount } from "svelte";

import type { AgentPage } from "./agent-tool.ts";

/** Offers the page's tools while the component that calls this is on the page. */
export function offerAgentTools(page: AgentPage): void {
  onMount(() => {
    // Not there in other browsers, nor on a page over plain HTTP.
    if (!("modelContext" in document)) {
      return;
    }
    let hasLeft = false;
    let endTools: (() => void) | undefined;
    import("./agent-tools-state.svelte.ts")
      .then(({ openAgentTools }) => {
        if (!hasLeft) {
          endTools = openAgentTools(page);
        }
      })
      // Nobody at the page asked for tools, so without a network it just has none (MC-08.6).
      .catch(() => undefined);
    return () => {
      hasLeft = true;
      endTools?.();
    };
  });
}
