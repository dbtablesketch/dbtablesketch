// The tools of one opening of a page or a diagram (MC-08.1). Every opening has a set of its own, so
// what an agent still calls after it has ended is refused, also when the next page or diagram offers
// a tool of the same name.
import type { AgentPage, AgentTool } from "./agent-tool.ts";
import { extraAgentTools } from "./agent-tools-hook.ts";
import { offerTool } from "./browser-tools.ts";

export class AgentToolSet {
  // Nothing on the page shows it, so it is no state: the effect below would follow itself.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #offered = new Map<string, { tool: AgentTool; end: AbortController }>();

  /**
   * Offers these tools and takes the others away. A tool that stays is left alone, so a call that is
   * running goes on.
   */
  offer(tools: readonly AgentTool[]): void {
    for (const [name, { tool, end }] of this.#offered) {
      if (!tools.includes(tool)) {
        this.#offered.delete(name);
        end.abort();
      }
    }
    for (const tool of tools) {
      if (!this.#offered.has(tool.name)) {
        const end = new AbortController();
        this.#offered.set(tool.name, { tool, end });
        void offerTool(tool, end.signal);
      }
    }
  }
}

/** Offers the page's tools while they fit what it shows, until the returned function is called. */
export function openAgentTools(page: AgentPage): () => void {
  const toolSet = new AgentToolSet();
  // Made once for each opening: a tool reads what it needs when it is called.
  const tools: AgentTool[] = [...(extraAgentTools?.() ?? [])];
  const stopFollowing = $effect.root(() => {
    $effect(() => {
      const isShown = page.name !== "diagram" || page.isShown();
      toolSet.offer(isShown ? tools : []);
    });
  });
  return () => {
    stopFollowing();
    toolSet.offer([]);
  };
}
