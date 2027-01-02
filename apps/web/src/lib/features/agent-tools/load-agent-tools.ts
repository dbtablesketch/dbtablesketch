// Tools for an agent in the person's browser (MC-08, decision D35). This file is in the first load,
// so it holds the check whether the browser takes tools and nothing else: whether they may be offered
// (MC-08.7), the tools, their texts and what knows the browser's API are loaded only where it does
// (MC-08.6).
import { onMount } from "svelte";

import type { AgentPage } from "./agent-tool.ts";

/** Offers the page's tools while the component that calls this is on the page. */
export function offerAgentTools(page: AgentPage): void {
  onMount(() => {
    // Chrome has the first from 162, and the second as a trial from 149 to 166. Neither is there in
    // other browsers, nor on a page over plain HTTP.
    if (!("toolManager" in window || "modelContext" in document)) {
      return;
    }
    let hasLeft = false;
    let endTools: (() => void) | undefined;
    import("./offer-while-allowed.svelte.ts")
      .then(({ offerWhileAllowed }) => {
        if (!hasLeft) {
          endTools = offerWhileAllowed(page);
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
